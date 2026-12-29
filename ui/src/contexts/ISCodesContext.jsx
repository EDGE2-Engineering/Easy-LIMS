import React, { createContext, useState, useEffect, useCallback, useContext, useMemo } from 'react';
import { apiClient } from '@/lib/apiClient';
import { logAudit } from '@/lib/auditLog';
import { useAuth } from '@/contexts/AuthContext';

const ISCodesContext = createContext();

const ISCodesProvider = ({ children }) => {
  const { user } = useAuth();
  const currentUserId = user?.id;
  const [isCodes, setIsCodes] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchIsCodes = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await apiClient
        .from('is_codes')
        .select('*')
        .order('code', { ascending: true });

      if (error) {
        console.error('Error fetching IS codes:', error.message);
        return;
      }

      if (Array.isArray(data)) {
        setIsCodes(data);
      }
    } catch (error) {
      console.error('Error loading IS codes:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const addIsCode = useCallback(
    async (isCodeData, userId = null) => {
      try {
        const { data, error } = await apiClient.from('is_codes').insert([isCodeData]).select();
        if (error) throw error;
        const created = Array.isArray(data) ? data[0] : data;
        if (created) {
          setIsCodes((prev) =>
            [...prev, created].sort((a, b) => (a.code || '').localeCompare(b.code || ''))
          );
          logAudit({
            userId: userId || currentUserId,
            entityType: 'is_code',
            entityId: created.id,
            entityName: created.description
              ? `${created.code} — ${created.description}`
              : created.code,
            action: 'CREATE',
          });
        }
        return created;
      } catch (error) {
        console.error('Error adding IS code:', error);
        throw error;
      }
    },
    [currentUserId]
  );

  const updateIsCode = useCallback(
    async (id, isCodeData, userId = null) => {
      try {
        const { data, error } = await apiClient
          .from('is_codes')
          .update(isCodeData)
          .eq('id', id)
          .select();

        if (error) throw error;
        const updated = Array.isArray(data) ? data[0] : data;
        if (updated) {
          setIsCodes((prev) =>
            prev
              .map((item) => (item.id === id ? updated : item))
              .sort((a, b) => (a.code || '').localeCompare(b.code || ''))
          );
          logAudit({
            userId: userId || currentUserId,
            entityType: 'is_code',
            entityId: id,
            entityName: updated.description
              ? `${updated.code} — ${updated.description}`
              : updated.code,
            action: 'UPDATE',
          });
        }
        return updated;
      } catch (error) {
        console.error('Error updating IS code:', error);
        throw error;
      }
    },
    [currentUserId]
  );

  const deleteIsCode = useCallback(
    async (id, userId = null) => {
      try {
        const toDelete = isCodes.find((item) => item.id === id);
        const { error } = await apiClient.from('is_codes').delete().eq('id', id);

        if (error) throw error;
        setIsCodes((prev) => prev.filter((item) => item.id !== id));
        logAudit({
          userId: userId || currentUserId,
          entityType: 'is_code',
          entityId: id,
          entityName: toDelete?.code,
          action: 'DELETE',
        });
      } catch (error) {
        console.error('Error deleting IS code:', error);
        throw error;
      }
    },
    [isCodes, currentUserId]
  );

  const fetchedRef = React.useRef(false);
  const ensureFetched = useCallback(() => {
    if (!fetchedRef.current) {
      fetchedRef.current = true;
      fetchIsCodes();
    }
  }, [fetchIsCodes]);

  const contextValue = useMemo(
    () => ({
      isCodes,
      loading,
      refreshIsCodes: fetchIsCodes,
      ensureFetched,
      addIsCode,
      updateIsCode,
      deleteIsCode,
    }),
    [isCodes, loading, fetchIsCodes, ensureFetched, addIsCode, updateIsCode, deleteIsCode]
  );

  return <ISCodesContext.Provider value={contextValue}>{children}</ISCodesContext.Provider>;
};

export const useISCodes = () => {
  const context = useContext(ISCodesContext);
  if (!context) {
    throw new Error('useISCodes must be used within an ISCodesProvider');
  }
  useEffect(() => {
    context.ensureFetched();
  }, [context]);
  return context;
};

export { ISCodesContext, ISCodesProvider };
