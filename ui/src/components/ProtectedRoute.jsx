import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/hooks/usePermissions';
import { Loader2, ShieldAlert } from 'lucide-react';

const ProtectedRoute = ({ children, capability = null }) => {
  const { user, loading } = useAuth();
  const { hasCapability } = usePermissions();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F1ED]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (capability && !hasCapability(capability)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 text-muted-foreground p-6">
        <ShieldAlert className="w-16 h-16 text-yellow-500 mb-4" />
        <h2 className="text-2xl font-bold text-gray-900">Access Denied</h2>
        <p className="mt-2 text-gray-500">
          Your role does not have permission to view this page.
        </p>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
