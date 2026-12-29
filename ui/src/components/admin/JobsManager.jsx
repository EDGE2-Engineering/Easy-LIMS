import React, { useState, useEffect, useMemo, useRef } from 'react';
import { cn, safeFormatDate } from '@/lib/utils';
import { encodeId, decodeId } from '@/lib/idObfuscation';
import {
  Search,
  Plus,
  ArrowLeft,
  Save,
  Loader2,
  Package,
  ArrowRight,
  FileText,
  ExternalLink,
  CheckCircle2,
  Edit,
  UserPlus,
  Trash2,
  AlertCircle,
  SortAsc,
  SortDesc,
  Calendar,
  Filter,
  X,
  Download,
  ClipboardList,
  Image as ImageIcon,
  Upload,
  Camera,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { apiClient } from '@/lib/apiClient';
import { logAudit } from '@/lib/auditLog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppDatePicker } from '@/components/ui/AppDatePicker';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { WORKFLOW_STATES, ROLES, ACTIONS, DEPARTMENTS } from '@/data/config';
import { useMaterials } from '@/contexts/MaterialsContext';
import { useWorkflowConfig } from '@/contexts/WorkflowContext';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import WorkflowPanel from '@/components/common/WorkflowPanel';
import TechnicianAssignment from './TechnicianAssignment';
import TestingManager from './TestingManager';
import MaterialInwardManager from './MaterialInwardManager';
import { themedReactSelectStyles } from '@/lib/reactSelectStyles';
import ReactSelect from 'react-select';
import ReportPreview from '@/components/ReportPreview';
import SiteLayoutUploadModal from './SiteLayoutUploadModal';
import SitePhotosUploadModal from './SitePhotosUploadModal';
import Rupee from '@/components/Rupee';
import { format } from 'date-fns';

const JobsManager = ({ id }) => {
  const { materials } = useMaterials();
  const [records, setRecords] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchParams] = useSearchParams();
  const [filterStatus, setFilterStatus] = useState(() => searchParams.get('status') || 'all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [linkedDocs, setLinkedDocs] = useState([]);
  const [woId, setWoId] = useState('');
  const [showingWoForm, setShowingWoForm] = useState(false);
  const [showingMaterialForm, setShowingMaterialForm] = useState(false);
  const [showingTechForm, setShowingTechForm] = useState(false);
  const [showingTestingForm, setShowingTestingForm] = useState(false);
  const [jobSamples, setJobSamples] = useState([]);
  const [inwardFieldTests, setInwardFieldTests] = useState([]);
  const [techAssignments, setTechAssignments] = useState([]);
  const [loadingJobSamples, setLoadingJobSamples] = useState(false);
  const [loadingTechAssignments, setLoadingTechAssignments] = useState(false);
  const [loadingJobDocs, setLoadingJobDocs] = useState(false);
  const [loadingJobDetails, setLoadingJobDetails] = useState(false);
  const [loadingTestingData, setLoadingTestingData] = useState(false);
  const [sortField, setSortField] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showingAuditLogs, setShowingAuditLogs] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [showingReportPreview, setShowingReportPreview] = useState(false);
  const [reportPreviewData, setReportPreviewData] = useState(null);
  const [reportPdfUrl, setReportPdfUrl] = useState(null);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [siteLayoutModalJob, setSiteLayoutModalJob] = useState(null);
  const [sitePhotosModalJob, setSitePhotosModalJob] = useState(null);
  const [isStatusTransitioning, setIsStatusTransitioning] = useState(false);
  const generateReportActionRef = useRef(null);
  // Increment to force child components (e.g. inline TestingManager) to remount and re-fetch
  const [jobDetailRefreshKey, setJobDetailRefreshKey] = useState(0);

  // Advanced Filters State (from ExpensesManager)
  const [filterByCreator, setFilterByCreator] = useState('all');
  const [filterByClient, setFilterByClient] = useState('all');
  const [filterByNabl, setFilterByNabl] = useState('all');
  const [filterDateStart, setFilterDateStart] = useState('');
  const [filterDateEnd, setFilterDateEnd] = useState('');
  const [datePreset, setDatePreset] = useState('custom');
  const [showFilters, setShowFilters] = useState(false);

  const creators = useMemo(() => {
    const set = new Set(records.map((r) => r.users?.full_name).filter(Boolean));
    return Array.from(set).sort();
  }, [records]);

  const applyDatePreset = (preset) => {
    const now = new Date();
    let start = '';
    let end = '';
    const formatDate = (date) => date.toISOString().split('T')[0];

    switch (preset) {
      case 'this_month':
        start = formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
        end = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
        break;
      case 'last_month':
        start = formatDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
        end = formatDate(new Date(now.getFullYear(), now.getMonth(), 0));
        break;
      case 'this_year':
        start = formatDate(new Date(now.getFullYear(), 0, 1));
        end = formatDate(new Date(now.getFullYear(), 11, 31));
        break;
      case 'last_year':
        start = formatDate(new Date(now.getFullYear() - 1, 0, 1));
        end = formatDate(new Date(now.getFullYear() - 1, 11, 31));
        break;
      case 'ytd':
        start = formatDate(new Date(now.getFullYear(), 0, 1));
        end = formatDate(now);
        break;
      case 'custom':
        start = '';
        end = '';
        break;
      default:
        break;
    }

    setFilterDateStart(start);
    setFilterDateEnd(end);
    setDatePreset(preset);
  };

  const downloadCSV = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'Job Code',
      'Client',
      'Project Name',
      'NABL Project',
      'Quotation Amount',
      'Created On',
      'Created By',
      'Status',
    ];
    const rows = filteredRecords.map((r) => [
      r.job_code,
      `"${r.clients?.client_name?.replace(/"/g, '""') || ''}"`,
      `"${r.project_name?.replace(/"/g, '""') || ''}"`,
      r.is_nabl_project ? 'Yes' : 'No',
      r.quotationAmount || 0,
      new Date(r.created_at).toLocaleDateString('en-IN'),
      r.users?.full_name || '-',
      getStatusLabel(r.status),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Jobs_Report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({
      title: 'Report Downloaded',
      description: `Exported ${filteredRecords.length} records to CSV.`,
    });
  };

  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const canModify = isAdmin() || user?.role === ROLES.MRO.slug;
  const isAnalyst = user?.role === ROLES.ANALYST.slug;
  const { workflow } = useWorkflowConfig();

  const [editingRecord, setEditingRecord] = useState(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState({
    isOpen: false,
    jobId: null,
    jobCode: '',
  });

  const hasTestingSection = useMemo(() => {
    if (!editingRecord?.status) return false;
    return (
      Object.values(WORKFLOW_STATES).indexOf(editingRecord.status) >=
      Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.UNDER_TESTING)
    );
  }, [editingRecord?.status]);

  const isJobDataLoading = Boolean(
    !isAddingNew &&
    (id || editingRecord) &&
    (loadingJobDetails ||
      loadingJobSamples ||
      loadingTechAssignments ||
      loadingJobDocs ||
      (hasTestingSection && loadingTestingData) ||
      isStatusTransitioning)
  );

  const lastLoadedJobIdRef = useRef(null);

  useEffect(() => {
    const rawId = id;
    const activeId = decodeId(rawId);
    if (activeId) {
      if (rawId && /^\d+$/.test(String(rawId).trim())) {
        navigate(`/jobs/${encodeId(activeId)}`, { replace: true });
      }
      const existing = records.find((r) => String(r.id) === String(activeId));
      if (existing) {
        setEditingRecord((prev) => (prev?.id === existing.id ? prev : { ...existing }));
        setIsAddingNew(false);
      }
      if (!authLoading && user?.id) {
        if (lastLoadedJobIdRef.current !== String(activeId)) {
          lastLoadedJobIdRef.current = String(activeId);
          setLoadingJobDetails(true);
          setLoadingJobSamples(true);
          setLoadingTechAssignments(true);
          setLoadingJobDocs(true);

          Promise.allSettled([
            fetchJobById(activeId),
            fetchJobSamples(activeId),
            fetchJobAssignments(activeId),
            fetchJobDocs(activeId),
          ]);
        }
      }
    } else {
      lastLoadedJobIdRef.current = null;
      setEditingRecord(null);
      setLoadingJobDetails(false);
    }
  }, [id, authLoading, user?.id]);

  const fetchJobById = async (jobId) => {
    if (!user || !user.id) return;
    setLoadingJobDetails(true);
    try {
      let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
      if (isNaN(userId)) {
        // Last resort: look up by username if ID is somehow invalid
        const { data: u } = await apiClient
          .from('users')
          .select('id')
          .eq('username', user.username)
          .maybeSingle();
        if (u) userId = u.id;
      }
      if (!userId || isNaN(userId)) return;

      const jobPromise = apiClient
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .maybeSingle();

      const assignPromise = (async () => {
        if (
          !isAdmin() &&
          (user?.role === ROLES.ANALYST.slug || user?.role === ROLES.TECHNICIAN.slug)
        ) {
          const { data: assignments, error: assignError } = await apiClient
            .from('job_to_technicians')
            .select('id')
            .eq('job_id', jobId)
            .eq('technician_id', userId);
          return { assignments, assignError };
        }
        return { assignments: [], assignError: null };
      })();

      const [{ data: rawData, error }, assignRes] = await Promise.all([
        jobPromise,
        assignPromise,
      ]);
      if (error) throw error;

      let data = rawData;
      if (data && data.client_id) {
        const { data: cData } = await apiClient.from('clients').select('id, client_name, client_address, gstin').eq('id', data.client_id).maybeSingle();
        if (cData) data = { ...data, clients: cData };
      } else if (data && !data.client_id && data.client_name) {
        const { data: cData } = await apiClient.from('clients').select('id, client_name, client_address, gstin').ilike('client_name', data.client_name.trim()).maybeSingle();
        if (cData) data = { ...data, client_id: cData.id, clients: cData };
      }

      if (data) {
        // Security check for analysts and technicians
        if (
          !isAdmin() &&
          (user?.role === ROLES.ANALYST.slug || user?.role === ROLES.TECHNICIAN.slug)
        ) {
          if (assignRes.assignError || !assignRes.assignments || assignRes.assignments.length === 0) {
            console.error('Access Denied Check:', {
              actualJobId: data.id,
              userId,
              userRole: user?.role,
              error: assignRes.assignError,
            });
            toast({
              title: 'Access Denied',
              description: 'You are not assigned to this job.',
              variant: 'destructive',
            });
            setEditingRecord(null);
            navigate('/jobs', { replace: true });
            return;
          }
        }

        setEditingRecord({ ...data });
        setIsAddingNew(false);
      } else {
        toast({
          title: 'Not Found',
          description: 'Job not found.',
          variant: 'destructive',
        });
        setEditingRecord(null);
        navigate('/jobs', { replace: true });
      }
    } catch (err) {
      console.error('Failed to fetch job by ID:', err);
    } finally {
      setLoadingJobDetails(false);
    }
  };

  const handleReceiveWorkOrder = async () => {
    setIsSaving(true);
    try {
      // Robustly determine the integer user ID for bigint columns
      let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
      if (isNaN(userId) && user.username) {
        const { data: userData } = await apiClient
          .from('users')
          .select('id')
          .eq('username', user.username)
          .maybeSingle();
        if (userData) userId = userData.id;
      }

      if (isNaN(userId)) {
        throw new Error(
          'Unable to determine a valid numeric User ID. Please try logging out and back in.'
        );
      }

      // 1. Update job Record
      const { error: updateError } = await apiClient
        .from('jobs')
        .update({
          work_order_id: woId,
          status: WORKFLOW_STATES.WORK_ORDER_RECEIVED,
          updated_at: new Date().toISOString(),
          updated_by: userId,
        })
        .eq('id', editingRecord.id);

      if (updateError) throw updateError;

      // 2. Log workflow transition
      const { error: logError } = await apiClient.from('job_workflow_logs').insert({
        job_id: editingRecord.id,
        from_state: editingRecord.status,
        to_state: WORKFLOW_STATES.WORK_ORDER_RECEIVED,
        action_id: 'RECEIVE_WORK_ORDER',
        performed_by: userId,
        remarks: `Work Order Received: ${woId}`,
      });
      if (logError) throw logError;

      toast({ title: 'Success', description: 'Work Order Received & Workflow Updated' });
      setShowingWoForm(false);
      setWoId('');
      reloadEditingRecord();
    } catch (err) {
      console.error(err);
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const fetchJobDocs = async (jobId) => {
    setLoadingJobDocs(true);
    try {
      const { data, error } = await apiClient.from('documents').select('*').eq('job_id', jobId);
      if (error) throw error;
      const sorted = (data || []).sort((a, b) => {
        if (a.document_type === 'Quotation' && b.document_type === 'Quotation') {
          return (b.version || 1) - (a.version || 1);
        }
        return new Date(b.created_at) - new Date(a.created_at);
      });
      setLinkedDocs(sorted);
    } catch (error) {
      console.error('Error fetching linked documents:', error);
    } finally {
      setLoadingJobDocs(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !id) {
      fetchRecords();
    }
  }, [
    authLoading,
    id,
    user,
    currentPage,
    itemsPerPage,
    sortField,
    sortOrder,
    searchTerm,
    filterStatus,
    filterByClient,
    filterByNabl,
    filterDateStart,
    filterDateEnd,
  ]);

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    const { data } = await apiClient.from('client_options').select('*');
    setClients(data || []);
  };

  // Automatically resolve client_id if editingRecord has client_name but missing client_id
  useEffect(() => {
    if (editingRecord && (!editingRecord.client_id || isNaN(Number(editingRecord.client_id))) && clients.length > 0) {
      const targetName = (editingRecord.client_name || editingRecord.clients?.client_name || '').trim().toLowerCase();
      if (targetName) {
        const matched = clients.find(
          (c) => (c.client_name || c.clientName || '').trim().toLowerCase() === targetName
        );
        if (matched?.id) {
          setEditingRecord((prev) => (prev ? {
            ...prev,
            client_id: matched.id,
            client_name: matched.client_name || matched.clientName,
            clients: matched,
          } : prev));
        }
      }
    }
  }, [clients, editingRecord?.client_name, editingRecord?.clients?.client_name, editingRecord?.client_id]);

  useEffect(() => {
    if (editingRecord?.id) {
      const hasTesting =
        Object.values(WORKFLOW_STATES).indexOf(editingRecord.status) >=
        Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.UNDER_TESTING);
      if (hasTesting) {
        setLoadingTestingData(true);
      } else {
        setLoadingTestingData(false);
      }
      if (lastLoadedJobIdRef.current !== String(editingRecord.id)) {
        lastLoadedJobIdRef.current = String(editingRecord.id);
        setLoadingJobSamples(true);
        setLoadingTechAssignments(true);
        setLoadingJobDocs(true);
        Promise.allSettled([
          fetchJobSamples(editingRecord.id),
          fetchJobAssignments(editingRecord.id),
          fetchJobDocs(editingRecord.id),
        ]);
      }
    } else {
      setJobSamples([]);
      setInwardFieldTests([]);
      setTechAssignments([]);
      setLinkedDocs([]);
      setLoadingJobSamples(false);
      setLoadingTechAssignments(false);
      setLoadingJobDocs(false);
      setLoadingTestingData(false);
    }
  }, [editingRecord?.id]);

  const fetchJobAssignments = async (jobId) => {
    setLoadingTechAssignments(true);
    try {
      const { data: rawAssignments, error } = await apiClient
        .from('job_to_technicians')
        .select('*')
        .eq('job_id', jobId);

      if (error) throw error;

      const techIds = [...new Set((rawAssignments || []).map((r) => r.technician_id).filter(Boolean))];
      if (techIds.length > 0) {
        const { data: techUsers } = await apiClient
          .from('users')
          .select('id, full_name, username, role, departments')
          .in('id', techIds);

        const merged = (techUsers || []).map((u) => {
          const match = (rawAssignments || []).find((r) => String(r.technician_id) === String(u.id));
          return {
            ...u,
            assigned_tests: match?.assigned_tests || '',
          };
        });
        setTechAssignments(merged);
      } else {
        setTechAssignments([]);
      }
    } catch (err) {
      console.error('Error fetching assignments:', err);
    } finally {
      setLoadingTechAssignments(false);
    }
  };

  const fetchJobSamples = async (jobId) => {
    setLoadingJobSamples(true);
    setInwardFieldTests([]);
    try {
      const { data: inwardRecords } = await apiClient
        .from('material_inward_register')
        .select('id, field_tests')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false });

      if (inwardRecords && inwardRecords.length > 0) {
        let fts = [];
        inwardRecords.forEach((r) => {
          let list = r.field_tests;
          if (typeof list === 'string') {
            try { list = JSON.parse(list); } catch (_) {}
          }
          if (Array.isArray(list)) {
            fts.push(...list);
          }
        });
        setInwardFieldTests([...new Set(fts)]);

        const inwardIds = inwardRecords.map((r) => r.id);
        const { data: rawSamples, error } = await apiClient
          .from('material_samples')
          .select('*')
          .in('inward_id', inwardIds);

        if (error) throw error;
        let samples = rawSamples || [];

        const userIds = [...new Set(samples.map((s) => s.received_by).filter(Boolean))];
        const centerIds = [...new Set(samples.map((s) => s.collection_center_id).filter(Boolean))];

        const [uDataRes, cDataRes] = await Promise.all([
          userIds.length > 0
            ? apiClient.from('users').select('id, full_name').in('id', userIds)
            : Promise.resolve({ data: [] }),
          centerIds.length > 0
            ? apiClient.from('collection_centers').select('id, name').in('id', centerIds)
            : Promise.resolve({ data: [] }),
        ]);

        let uMap = new Map();
        if (uDataRes?.data) {
          uDataRes.data.forEach((u) => { uMap.set(String(u.id), u); uMap.set(Number(u.id), u); });
        }

        let cMap = new Map();
        if (cDataRes?.data) {
          cDataRes.data.forEach((c) => { cMap.set(String(c.id), c); cMap.set(Number(c.id), c); });
        }

        samples = samples.map((s) => ({
          ...s,
          users: s.received_by ? uMap.get(String(s.received_by)) || null : null,
          collection_centers: s.collection_center_id ? cMap.get(String(s.collection_center_id)) || null : null,
        }));

        setJobSamples(samples);
      } else {
        setJobSamples([]);
        setInwardFieldTests([]);
      }
    } catch (err) {
      console.error('Error fetching samples:', err);
    } finally {
      setLoadingJobSamples(false);
    }
  };

  const computeGrandTotal = (doc) => {
    if (!doc?.content) return null;
    const { items = [], discount = 0 } = doc.content;
    const subtotal = items.reduce((sum, item) => sum + (item.total || 0), 0);
    const discountAmt = (subtotal * Number(discount)) / 100;
    const afterDiscount = subtotal - discountAmt;
    const tax = afterDiscount * 0.18; // 18% GST
    return afterDiscount + tax;
  };

  const [totalRecords, setTotalRecords] = useState(0);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const from = (currentPage - 1) * itemsPerPage;
      const to = from + itemsPerPage - 1;

      let query = apiClient
        .from('jobs')
        .select('*')
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (searchTerm) {
        query = query.ilike('job_code', searchTerm);
      }
      if (filterStatus && filterStatus !== 'all') {
        query = query.eq('status', filterStatus);
      }
      if (filterByClient && filterByClient !== 'all') {
        query = query.eq('client_id', filterByClient);
      }
      if (filterByNabl === 'true' || filterByNabl === 'false') {
        query = query.eq('is_nabl_project', filterByNabl === 'true');
      }
      if (filterDateStart) {
        query = query.gte('created_at', filterDateStart);
      }
      if (filterDateEnd) {
        query = query.lte('created_at', filterDateEnd);
      }

      if (!isAdmin() && user?.role !== ROLES.MRO.slug) {
        let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
        if (isNaN(userId)) userId = -1;

        if (user?.role === ROLES.ANALYST.slug || user?.role === ROLES.TECHNICIAN.slug) {
          const { data: assignments } = await apiClient
            .from('job_to_technicians')
            .select('job_id')
            .eq('technician_id', userId);

          const assignedJobIds = (assignments || []).map((a) => a.job_id);
          if (assignedJobIds.length > 0) {
            query = query.in('id', assignedJobIds);
          } else {
            query = query.eq('id', 0);
          }
        } else {
          query = query.eq('created_by', userId);
        }
      }

      const { data: rawJobs, count, error } = await query;
      if (error) throw error;

      setRecords(rawJobs || []);
      setTotalRecords(count != null ? count : (rawJobs ? rawJobs.length : 0));
    } catch (error) {
      console.error('Fetch Jobs Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const reloadEditingRecord = async () => {
    if (!editingRecord?.id) return;
    setIsStatusTransitioning(true);
    const jobId = editingRecord.id;
    try {
      const { data: rawData, error } = await apiClient
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .maybeSingle();
      if (error) throw error;

      let data = rawData;
      if (data && data.client_id) {
        const { data: cData } = await apiClient.from('clients').select('id, client_name, client_address, gstin').eq('id', data.client_id).maybeSingle();
        if (cData) data = { ...data, clients: cData };
      } else if (data && !data.client_id && data.client_name) {
        const { data: cData } = await apiClient.from('clients').select('id, client_name, client_address, gstin').ilike('client_name', data.client_name.trim()).maybeSingle();
        if (cData) data = { ...data, client_id: cData.id, clients: cData };
      }
      if (data) {
        setEditingRecord({ ...data });
        const hasTesting =
          Object.values(WORKFLOW_STATES).indexOf(data.status) >=
          Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.UNDER_TESTING);
        if (hasTesting) {
          setLoadingTestingData(true);
        }
      }
      // Explicitly refresh child data & list
      await Promise.all([
        fetchJobSamples(jobId),
        fetchJobAssignments(jobId),
        fetchJobDocs(jobId),
        fetchRecords(),
      ]);
      // Bump the refresh key so inline child components (TestingManager, etc.) remount and re-fetch
      setJobDetailRefreshKey((k) => k + 1);
    } catch (error) {
      console.error('Failed to reload record:', error);
    } finally {
      setIsStatusTransitioning(false);
    }
  };

  const handleGenerateReport = async () => {
    try {
      // Fetch geotechnical test data from job_tests table (always fresh)
      const { data: testData } = await apiClient
        .from('job_tests')
        .select('*')
        .eq('job_id', editingRecord.id);

      // Find GeotechData (Soil and Rock > Soil > Rock priority)
      const resolveCategoryName = (cat) =>
        materials.find((m) => String(m.id) === String(cat))?.name || cat || '';

      let geotechData = null;
      let geotechMaterialType = '';
      for (const cat of ['Soil and Rock', 'Soil', 'Rock']) {
        const entry = (testData || []).find(
          (t) => resolveCategoryName(t.category).toLowerCase().trim() === cat.toLowerCase()
        );
        if (entry?.results?.GeotechData) {
          geotechData = entry.results.GeotechData;
          geotechMaterialType = resolveCategoryName(entry.category).trim();
          break;
        }
      }
      if (!geotechData && testData?.length) {
        const anyEntry = testData.find((t) => t.results?.GeotechData);
        if (anyEntry) {
          geotechData = anyEntry.results.GeotechData;
          geotechMaterialType = resolveCategoryName(anyEntry.category).trim();
        }
      }
      console.log(
        '[handleGenerateReport] testData categories:',
        (testData || []).map((t) => t.category)
      );
      console.log('[handleGenerateReport] geotechData maxDepths:', geotechData?.maxDepths);

      const reportNumber = `RPT/${new Date().getFullYear()}/${String(editingRecord.id).padStart(3, '0')}`;

      const defaultGeotechData = {
        boreholeLogs: [
          [
            {
              fromDepth: '',
              toDepth: '',
              natureOfSampling: '',
              soilType: '',
              waterTable: false,
              spt1: '',
              spt2: '',
              spt3: '',
              shearParameters: { cValue: '', phiValue: '' },
              coreLength: '',
              coreRecovery: '',
              rqd: '',
              sbc: '',
            },
          ],
        ],
        maxDepths: [],
        latitudes: [],
        longitudes: [],
        startDates: [],
        completionDates: [],
        gwtValues: [],
        locations: [],
        structureTypes: [],
        labTestResults: [
          [
            {
              depth: '',
              bulkDensity: '',
              moistureContent: '',
              grainSizeDistribution: { gravel: '', sand: '', siltAndClay: '' },
              atterbergLimits: { liquidLimit: '', plasticLimit: '', plasticityIndex: '' },
              specificGravity: '',
              freeSwellIndex: '',
              shrinkageLimit: '',
              shrinkageRatio: '',
              shrinkageData: null,
              lightCompaction: null,
              heavyCompaction: null,
            },
          ],
        ],
        sbcDetails: [
          [
            {
              structure: '',
              chainage: '',
              depthFromGL: '',
              scourDepthFromGL: '',
              strata: '',
              fieldNValue: '',
              typeOfCorrection: '',
              cpLayerThickness: '',
              liquidLimit: '',
              width: '',
              footingLength: '',
              shapeOfFooting: '',
            },
          ],
        ],
        grainSizeAnalysis: [
          [
            {
              depth: '',
              sieve1: '',
              sieve2: '',
              sieve3: '',
              sieve4: '',
              sieve5: '',
              sieve6: '',
              sieve7: '',
              sieve8: '',
              sieve9: '',
            },
          ],
        ],
        subSoilProfile: [[{ depth: '', description: '' }]],
        directShearResults: [
          [
            {
              shearBoxSize: '',
              depthOfSample: '',
              cValue: '',
              phiValue: '',
              stressReadings: [{ normalStress: '', shearStress: '' }],
            },
          ],
        ],
        chemicalAnalysis: [
          { phValue: '', sulphates: '', chlorides: '', additionalKeys: [{ key: '', value: '' }] },
        ],
        pointLoadStrength: [],
        pointLoadStrengthLump: [],
        foundationRockFormations: [],
      };

      // If a report already exists, preserve its user-edited fields but refresh geotech data
      const existingReport = linkedDocs.find((d) => d.document_type === 'Report');
      const existingContent = existingReport?.content || {};

      const formData = {
        projectType: editingRecord.project_name || '',
        projectName: editingRecord.project_name || '',
        location: editingRecord.project_address || existingContent.location || '',
        reportId: existingContent.reportId || reportNumber,
        projectDetails: editingRecord.project_name || '',
        client: editingRecord.clients?.client_name || '',
        clientId: editingRecord.client_id || null,
        clientAddress: editingRecord.clients?.client_address || '',
        latitude: existingContent.latitude || '',
        longitude: existingContent.longitude || '',
        jobId: editingRecord.id,
        siteId: editingRecord.job_code || '',
        anchorId: existingContent.anchorId || '',
        siteName: editingRecord.project_name || '',
        siteAddress: editingRecord.site_address || editingRecord.project_address || '',
        surveyDate: existingContent.surveyDate || new Date().toISOString().split('T')[0],
        groundWaterTable: existingContent.groundWaterTable || 'Not Encountered',
        reportCreatedOn: existingContent.reportCreatedOn || new Date().toISOString().split('T')[0],
        recommendations: existingContent.recommendations || '',
        depthOfFoundation: existingContent.depthOfFoundation || '',
        isCodes: existingContent.isCodes || [
          { key: 'Natural water content', value: 'IS:2720 - (Part 2) - 1973' },
          { key: 'Grain size analysis', value: 'IS:2720 - (Part 4) - 1985' },
          { key: 'Atterberg Limits', value: 'IS:2720 - (Part 5) - 1985' },
          { key: 'Field density', value: 'IS:2720 - (Part 10) - 1993' },
          { key: 'Specific Gravity', value: 'IS:2720 - (Part 3) - 1980' },
          { key: 'Standard penetration test (SPT)', value: 'IS:2131 - 1981' },
          { key: 'Shear strength parameters', value: 'IS:2720 - (Part 13) - 1986' },
          { key: 'Free Swell Index', value: 'IS:2720 - (Part 40) - 1977' },
          { key: 'Chemical Analysis', value: 'IS:2720 - (Part 26) - 1987 & (Part 27) - 1977' },
        ],
        surveyReport: existingContent.surveyReport || [
          { key: 'Weather condition', value: '' },
          { key: 'Site Dimension', value: '' },
          { key: 'Ground or seepage water', value: '' },
        ],
        includeSurveyReportNote: existingContent.includeSurveyReportNote || false,
        surveyReportNote: existingContent.surveyReportNote || '',
        conclusions: existingContent.conclusions || [
          {
            value: 'SPT values indicate that the soil strata up to a termination depth is [VALUE].',
          },
          { value: 'The [VALUE] present in the soil strata is found to be [VALUE] in nature.' },
          { value: 'Ground water table [VALUE] at the time of investigation in the bore hole.' },
        ],
        recommendationTypes: existingContent.recommendationTypes || { rock: false, soil: true },
        materialType: geotechMaterialType || existingContent.materialType || '',
        siteLayoutImage: editingRecord.site_layout_image || existingContent.siteLayoutImage || null,
        sitePhotos:
          Array.isArray(editingRecord.site_photos) && editingRecord.site_photos.length > 0
            ? editingRecord.site_photos
            : existingContent.sitePhotos || [],
        // Always use fresh geotech data from job_tests
        ...(geotechData
          ? {
              ...geotechData,
              isCodes:
                Array.isArray(geotechData.isCodes) && geotechData.isCodes.length > 0
                  ? geotechData.isCodes
                  : existingContent.isCodes || [
                      { key: 'Natural water content', value: 'IS:2720 - (Part 2) - 1973' },
                      { key: 'Grain size analysis', value: 'IS:2720 - (Part 4) - 1985' },
                      { key: 'Atterberg Limits', value: 'IS:2720 - (Part 5) - 1985' },
                      { key: 'Field density', value: 'IS:2720 - (Part 10) - 1993' },
                      { key: 'Specific Gravity', value: 'IS:2720 - (Part 3) - 1980' },
                      { key: 'Standard penetration test (SPT)', value: 'IS:2131 - 1981' },
                      { key: 'Shear strength parameters', value: 'IS:2720 - (Part 13) - 1986' },
                      { key: 'Free Swell Index', value: 'IS:2720 - (Part 40) - 1977' },
                      {
                        key: 'Chemical Analysis',
                        value: 'IS:2720 - (Part 26) - 1987 & (Part 27) - 1977',
                      },
                    ],
              selectedIsCodes:
                Array.isArray(geotechData.isCodes) && geotechData.isCodes.length > 0
                  ? geotechData.isCodes
                  : existingContent.selectedIsCodes || [],
              maxDepths: geotechData.maxDepths?.length
                ? geotechData.maxDepths
                : existingContent.maxDepths || [],
              latitudes: geotechData.latitudes?.length
                ? geotechData.latitudes
                : existingContent.latitudes || [],
              longitudes: geotechData.longitudes?.length
                ? geotechData.longitudes
                : existingContent.longitudes || [],
              startDates: geotechData.startDates?.length
                ? geotechData.startDates
                : existingContent.startDates || [],
              completionDates: geotechData.completionDates?.length
                ? geotechData.completionDates
                : existingContent.completionDates || [],
              gwtValues: geotechData.gwtValues?.length
                ? geotechData.gwtValues
                : existingContent.gwtValues || [],
              locations: geotechData.locations?.length
                ? geotechData.locations
                : existingContent.locations || [],
              structureTypes: geotechData.structureTypes?.length
                ? geotechData.structureTypes
                : existingContent.structureTypes || [],
            }
          : defaultGeotechData),
      };

      setReportPreviewData(formData);

      // Call Backend REST API to generate the PDF
      try {
        toast({
          title: 'Generating Report...',
          description: 'Sumbitting details to generate report PDF...',
        });
        const pdfBlob = await apiClient.api.reports.generatePdf(formData);
        const url = URL.createObjectURL(pdfBlob);
        setReportPdfUrl(url);
        toast({
          title: 'Report PDF Generated',
          description: 'Reported PDF file generated successfully.',
          className: 'bg-green-50 border-green-200 text-green-900',
        });
      } catch (backendErr) {
        console.warn('Backend PDF generation notice:', backendErr);
      }

      setShowingReportPreview(true);
    } catch (err) {
      console.error('Error generating report preview:', err);
      toast({ title: 'Error', description: 'Failed to load report data.', variant: 'destructive' });
    }
  };

  const handleSaveReport = async () => {
    if (!generateReportActionRef.current) return;
    setIsSavingReport(true);
    try {
      let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
      if (isNaN(userId) && user.username) {
        const { data: userData } = await apiClient
          .from('users')
          .select('id')
          .eq('username', user.username)
          .maybeSingle();
        if (userData) userId = userData.id;
      }

      const existingReport = linkedDocs.find((d) => d.document_type === 'Report');
      const reportNumber =
        reportPreviewData?.reportId ||
        `RPT/${new Date().getFullYear()}/${String(editingRecord.id).padStart(3, '0')}`;

      const docPayload = {
        document_type: 'Report',
        job_id: editingRecord.id,
        client_id: editingRecord.client_id || null,
        quote_number: reportNumber,
        content: reportPreviewData,
        created_by: userId,
        updated_at: new Date().toISOString(),
      };

      if (existingReport) {
        const { error } = await apiClient
          .from('documents')
          .update(docPayload)
          .eq('id', existingReport.id);
        if (error) throw error;
        logAudit({
          userId,
          entityType: 'document',
          entityId: existingReport.id,
          entityName: docPayload.quote_number,
          action: 'UPDATE',
        });
      } else {
        const { data, error } = await apiClient.from('documents').insert([docPayload]).select();
        if (error) throw error;
        logAudit({
          userId,
          entityType: 'document',
          entityId: data?.[0]?.id,
          entityName: docPayload.quote_number,
          action: 'CREATE',
        });
      }

      // Transition workflow → REPORT_GENERATED
      await generateReportActionRef.current('GENERATE_REPORT');

      toast({
        title: 'Report Generated',
        description: 'The report has been saved and the job status updated.',
      });
      setShowingReportPreview(false);
      setReportPdfUrl(null);
      generateReportActionRef.current = null;
      reloadEditingRecord();
    } catch (err) {
      console.error('Error saving report:', err);
      toast({
        title: 'Error',
        description: 'Failed to save report: ' + err.message,
        variant: 'destructive',
      });
    } finally {
      setIsSavingReport(false);
    }
  };

  const fetchAuditLogs = async (jobId) => {
    setLoadingLogs(true);
    try {
      const { data, error } = await apiClient
        .from('job_workflow_logs')
        .select(
          `
                    *,
                    users:performed_by(full_name, username)
                `
        )
        .eq('job_id', jobId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAuditLogs(data || []);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
      toast({ title: 'Error', description: 'Failed to fetch audit logs', variant: 'destructive' });
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Ensure client_id is an integer, with comprehensive fallbacks from page data
      let clientId =
        typeof editingRecord.client_id === 'string'
          ? parseInt(editingRecord.client_id)
          : editingRecord.client_id;

      if (!clientId || isNaN(clientId)) {
        if (editingRecord.clients?.id) {
          clientId =
            typeof editingRecord.clients.id === 'string'
              ? parseInt(editingRecord.clients.id)
              : editingRecord.clients.id;
        }
      }

      // If clientId still missing, attempt resolution from client_name
      const targetName = (editingRecord.client_name || editingRecord.clients?.client_name || '').trim();
      if ((!clientId || isNaN(clientId)) && targetName) {
        // 1. Check loaded clients list
        if (clients?.length > 0) {
          const matched = clients.find(
            (c) => (c.client_name || c.clientName || '').trim().toLowerCase() === targetName.toLowerCase()
          );
          if (matched?.id) {
            clientId = parseInt(matched.id);
          }
        }
        // 2. Query clients table by name if still not found
        if (!clientId || isNaN(clientId)) {
          try {
            const { data: dbClient } = await apiClient
              .from('clients')
              .select('id, client_name')
              .ilike('client_name', targetName)
              .maybeSingle();
            if (dbClient?.id) {
              clientId = parseInt(dbClient.id);
            }
          } catch (e) {
            console.warn('Could not query client by name:', e);
          }
        }
      }

      if (!clientId || isNaN(clientId)) {
        throw new Error('Please select a valid client.');
      }

      const payload = {
        client_id: clientId,
        project_name: editingRecord.project_name || '',
        project_address: editingRecord.project_address || null,
        is_nabl_project: Boolean(editingRecord.is_nabl_project),
        work_order_id: editingRecord.work_order_id || null,
        status: editingRecord.status,
        ...(editingRecord.test_types ? { test_types: editingRecord.test_types } : {}),
        ...(isAddingNew && Array.isArray(editingRecord.site_photos)
          ? { site_photos: editingRecord.site_photos }
          : {}),
        updated_at: new Date().toISOString(),
      };

      if (isAddingNew) {
        // Robustly determine the integer user ID for bigint columns
        let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;

        // If the ID is a UUID string (not numeric), try to resolve it from the users table
        if (isNaN(userId) && user.username) {
          const { data: userData } = await apiClient
            .from('users')
            .select('id')
            .eq('username', user.username)
            .maybeSingle();
          if (userData) userId = userData.id;
        }

        if (isNaN(userId)) {
          throw new Error(
            'Unable to determine a valid numeric User ID. Please try logging out and back in.'
          );
        }

        // Ensure we don't send any 'id' field for new records to let DB auto-generate it
        const insertData = {
          ...payload,
          created_by: userId,
          updated_by: userId,
        };

        const { data, error } = await apiClient.from('jobs').insert(insertData).select();
        if (error) throw error;
        logAudit({
          userId,
          entityType: 'job',
          entityId: data?.[0]?.id,
          entityName: data?.[0]?.job_code,
          action: 'CREATE',
        });
      } else {
        let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
        if (isNaN(userId) && user.username) {
          const { data: userData } = await apiClient
            .from('users')
            .select('id')
            .eq('username', user.username)
            .maybeSingle();
          if (userData) userId = userData.id;
        }

        const { error } = await apiClient
          .from('jobs')
          .update({
            ...payload,
            updated_by: userId || 1, // Fallback to 1 if still not found for updates
          })
          .eq('id', editingRecord.id);
        if (error) throw error;
        logAudit({
          userId,
          entityType: 'job',
          entityId: editingRecord.id,
          entityName: editingRecord.job_code,
          action: 'UPDATE',
        });
      }
      toast({ title: 'Success', description: 'Job saved successfully' });
      // If we were adding a new job, return to the jobs list
      if (isAddingNew) {
        setIsAddingNew(false);
        setEditingRecord(null);
        navigate('/jobs');
      } else {
        await reloadEditingRecord();
      }
      fetchRecords();
    } catch (err) {
      console.error('Save Error:', err);
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSiteLayoutSaved = (savedBase64) => {
    const targetJobId = siteLayoutModalJob?.id;
    if (!targetJobId) return;
    const hasLayout = Boolean(savedBase64);
    setEditingRecord((prev) =>
      prev && String(prev.id) === String(targetJobId)
        ? { ...prev, site_layout_image: savedBase64, has_site_layout: hasLayout }
        : prev
    );
    setRecords((prev) =>
      prev.map((row) =>
        String(row.id) === String(targetJobId)
          ? { ...row, has_site_layout: hasLayout }
          : row
      )
    );
  };

  const handleSitePhotosSaved = (savedPhotos) => {
    const photosArray = Array.isArray(savedPhotos) ? savedPhotos : [];
    const targetJobId = sitePhotosModalJob?.id;

    // Job creation mode (unsaved new job)
    if (!targetJobId) {
      setEditingRecord((prev) =>
        prev
          ? { ...prev, site_photos: photosArray, site_photos_count: photosArray.length }
          : prev
      );
      return;
    }

    setEditingRecord((prev) =>
      prev && String(prev.id) === String(targetJobId)
        ? { ...prev, site_photos: photosArray, site_photos_count: photosArray.length }
        : prev
    );
    setRecords((prev) =>
      prev.map((row) =>
        String(row.id) === String(targetJobId)
          ? { ...row, site_photos_count: photosArray.length }
          : row
      )
    );
  };

  const handleDeleteClick = (job) => {
    setDeleteConfirmation({
      isOpen: true,
      jobId: job.id,
      jobCode: job.job_code || job.job_id,
    });
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation.jobId) return;

    try {
      const jobId = deleteConfirmation.jobId;

      // 1. Get inward register ID to delete samples
      const { data: inwardRecords } = await apiClient
        .from('material_inward_register')
        .select('id')
        .eq('job_id', jobId);

      if (inwardRecords && inwardRecords.length > 0) {
        const inwardIds = inwardRecords.map((r) => r.id);
        // 2. Delete material samples
        await apiClient.from('material_samples').delete().in('inward_id', inwardIds);
        // 3. Delete material inward register
        await apiClient.from('material_inward_register').delete().in('id', inwardIds);
      }

      // 4. Delete job tests
      await apiClient.from('job_tests').delete().eq('job_id', jobId);

      // 5. Delete job workflow logs
      await apiClient.from('job_workflow_logs').delete().eq('job_id', jobId);

      // 6. Delete linked documents
      await apiClient.from('documents').delete().eq('job_id', jobId);

      // 7. Finally delete the job itself
      const { error } = await apiClient.from('jobs').delete().eq('id', jobId);

      if (error) throw error;

      logAudit({
        userId: user?.id,
        entityType: 'job',
        entityId: jobId,
        entityName: deleteConfirmation.jobCode,
        action: 'DELETE',
      });

      toast({ title: 'Success', description: 'Job and all related data deleted successfully' });
      fetchRecords();
    } catch (err) {
      console.error('Delete Error:', err);
      toast({
        title: 'Error',
        description: 'Failed to delete job: ' + err.message,
        variant: 'destructive',
      });
    } finally {
      setDeleteConfirmation({ isOpen: false, jobId: null, jobCode: '' });
    }
  };

  const getStatusLabel = (status) => workflow.states[status]?.label || status;
  const getStatusBadgeClasses = (status) => {
    switch (status) {
      case WORKFLOW_STATES.JOB_CREATED:
        return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 hover:bg-gray-200';
      case WORKFLOW_STATES.QUOTATION_SENT:
        return 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-800 hover:bg-yellow-100';
      case WORKFLOW_STATES.WORK_ORDER_RECEIVED:
        return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800 hover:bg-orange-100';
      case WORKFLOW_STATES.MATERIAL_RECEIVED:
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800 hover:bg-amber-100';
      case WORKFLOW_STATES.TECHNICIANS_ASSIGNED:
        return 'bg-lime-50 text-lime-700 border-lime-200 dark:bg-lime-900/30 dark:text-lime-300 dark:border-lime-800 hover:bg-lime-100';
      case WORKFLOW_STATES.UNDER_TESTING:
        return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800 hover:bg-blue-100';
      case WORKFLOW_STATES.TEST_DATA_UNDER_REVIEW:
        return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800 hover:bg-indigo-100';
      case WORKFLOW_STATES.DATA_VERIFIED:
        return 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/30 dark:text-violet-300 dark:border-violet-800 hover:bg-violet-100';
      case WORKFLOW_STATES.REPORT_GENERATED:
        return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800 hover:bg-purple-100';
      case WORKFLOW_STATES.REPORT_UNDER_REVIEW:
        return 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-900/30 dark:text-fuchsia-300 dark:border-fuchsia-800 hover:bg-fuchsia-100';
      case WORKFLOW_STATES.REPORT_SIGNED:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800 hover:bg-emerald-100';
      case WORKFLOW_STATES.INVOICE_GENERATED:
        return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-800 hover:bg-teal-100';
      case WORKFLOW_STATES.AWAITING_PAYMENT:
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800 hover:bg-rose-100';
      case WORKFLOW_STATES.PAYMENT_RECEIVED:
        return 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800 hover:bg-green-100';
      case WORKFLOW_STATES.REPORT_RELEASED:
        return 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-900/30 dark:text-cyan-300 dark:border-cyan-800 hover:bg-cyan-100';
      case WORKFLOW_STATES.JOB_COMPLETE:
        return 'bg-green-100 text-green-800 border-green-300 dark:bg-green-800/40 dark:text-green-400 dark:border-green-700 hover:bg-green-200';
      default:
        return 'bg-primary/10 text-primary border-primary/20 dark:bg-primary/20 dark:text-primary-foreground dark:border-primary/30';
    }
  };

  const filteredRecords = useMemo(() => {
    let result = records.filter((r) => {
      // Search filter
      const searchStr = searchTerm.toLowerCase();
      const matchesSearch =
        (r.job_code || r.job_id)?.toLowerCase().includes(searchStr) ||
        (r.client_name || r.clients?.client_name || '')?.toLowerCase().includes(searchStr) ||
        r.project_name?.toLowerCase().includes(searchStr);
      if (!matchesSearch) return false;

      // Status filter
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;

      // Creator filter
      if (filterByCreator !== 'all' && (r.created_by_name || r.users?.full_name) !== filterByCreator) return false;

      // Client filter
      if (filterByClient !== 'all' && String(r.client_id) !== String(filterByClient)) return false;

      // NABL Project filter
      if (filterByNabl === 'true' && !r.is_nabl_project) return false;
      if (filterByNabl === 'false' && Boolean(r.is_nabl_project)) return false;

      // Date range filter
      if (filterDateStart && new Date(r.created_at) < new Date(filterDateStart + 'T00:00:00'))
        return false;
      if (filterDateEnd && new Date(r.created_at) > new Date(filterDateEnd + 'T23:59:59'))
        return false;

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      let valA, valB;

      if (sortField === 'client_name') {
        valA = a.client_name || a.clients?.client_name || '';
        valB = b.client_name || b.clients?.client_name || '';
      } else if (sortField === 'quotationAmount') {
        valA = a.quotationAmount != null ? a.quotationAmount : -1;
        valB = b.quotationAmount != null ? b.quotationAmount : -1;
      } else {
        valA = a[sortField] || '';
        valB = b[sortField] || '';
      }

      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [
    records,
    searchTerm,
    filterStatus,
    sortField,
    sortOrder,
    filterByCreator,
    filterByClient,
    filterByNabl,
    filterDateStart,
    filterDateEnd,
  ]);

  // Server-side Pagination calculations
  const totalPages = Math.ceil(totalRecords / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedRecords = records;

  // Reset to page 1 when search or filter values change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    filterStatus,
    filterByCreator,
    filterByClient,
    filterByNabl,
    filterDateStart,
    filterDateEnd,
  ]);

  const resetAll = () => {
    setSearchTerm('');
    setFilterStatus('all');
    setSortField('created_at');
    setSortOrder('desc');
    setFilterByCreator('all');
    setFilterByClient('all');
    setFilterByNabl('all');
    setFilterDateStart('');
    setFilterDateEnd('');
    setDatePreset('custom');
  };

  if (id && !editingRecord) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm pointer-events-auto select-none cursor-wait transition-colors">
        <Loader2 className="w-10 h-10 animate-spin text-primary mb-3" />
        <p className="text-sm font-medium text-muted-foreground">Loading job…</p>
      </div>
    );
  }

  if (editingRecord) {
    return (
      <div className="space-y-6 bg-white dark:bg-card p-2 rounded-xl border border-gray-100 dark:border-border shadow-sm animate-in fade-in slide-in-from-right-4 duration-500 relative">
        {isJobDataLoading && (
          <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm pointer-events-auto select-none cursor-wait transition-colors">
            <Loader2 className="w-10 h-10 animate-spin text-primary mb-3" />
            <p className="text-sm font-medium text-muted-foreground">Loading job…</p>
          </div>
        )}
        <div className="flex justify-between items-center mb-2">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                // Close the detail view and navigate back to job listing
                setEditingRecord(null);
                setIsAddingNew(false);
                navigate('/jobs');
              }}
              className="rounded-full bg-gray-50 dark:bg-muted hover:bg-primary/10 hover:text-primary transition-all"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-foreground">
                {isAddingNew ? 'Create New Job' : `Job ID: ${editingRecord.job_code}`}
              </h2>
              <p className="text-xs text-gray-500 dark:text-muted-foreground">
                Manage job details and track its progress in the laboratory workflow.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!isAddingNew && editingRecord?.id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSiteLayoutModalJob(editingRecord)}
                className={cn(
                  'text-xs font-semibold flex items-center gap-1.5 rounded-lg px-3',
                  editingRecord.site_layout_image || editingRecord.has_site_layout
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-primary/30 text-primary hover:bg-primary/5'
                )}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Site Layout
                {(editingRecord.site_layout_image || editingRecord.has_site_layout) && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSitePhotosModalJob(editingRecord || { id: null, site_photos: [] })}
              className={cn(
                'text-xs font-semibold flex items-center gap-1.5 rounded-lg px-3',
                (editingRecord?.site_photos?.length || editingRecord?.site_photos_count || 0) > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-primary/30 text-primary hover:bg-primary/5'
              )}
            >
              <Camera className="w-3.5 h-3.5" />
              Upload Site Photos
              {(editingRecord?.site_photos?.length || editingRecord?.site_photos_count || 0) > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                  {editingRecord?.site_photos?.length || editingRecord?.site_photos_count}
                </span>
              )}
            </Button>
            {!isAddingNew && canModify && isAdmin() && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowingAuditLogs(true);
                  fetchAuditLogs(editingRecord.id);
                }}
                className="text-[10px] font-bold text-blue-500 hover:text-blue-600 hover:bg-blue-50 uppercase tracking-widest flex items-center gap-2 transition-all rounded-lg px-3"
              >
                <FileText className="w-3.5 h-3.5" />
                Audit Logs
              </Button>
            )}
          </div>
        </div>

        {!isAddingNew && (
          <div className="mb-2 space-y-2">
            {/* <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Workflow Actions</h3> */}
            <WorkflowPanel
              jobId={editingRecord.id}
              currentStatus={editingRecord.status}
              isReloading={isStatusTransitioning}
              onTransition={reloadEditingRecord}
              onActionClick={async (actionId, action, performAction) => {
                if (actionId === 'SEND_QUOTATION') {
                  const existingQuotation = linkedDocs.find((d) => d.document_type === 'Quotation');
                  if (existingQuotation) {
                    const success = await performAction(actionId);
                    if (success) {
                      navigate(`/doc/${encodeId(existingQuotation.id)}`);
                    }
                    return false;
                  }
                }
                if (actionId === 'RECEIVE_WORK_ORDER') {
                  setShowingWoForm(true);
                  return false;
                }
                if (actionId === 'RECEIVE_MATERIAL') {
                  setShowingMaterialForm(true);
                  return false;
                }
                if (actionId === 'ASSIGN_TECHNICIANS') {
                  setShowingTechForm(true);
                  return false;
                }
                if (actionId === 'START_TESTING') {
                  setShowingTestingForm(true);
                }
                if (actionId === 'GENERATE_REPORT') {
                  generateReportActionRef.current = performAction;
                  await handleGenerateReport();
                  return false;
                }
                if (actionId === 'GENERATE_INVOICE') {
                  const existingInvoice = linkedDocs.find((d) => d.document_type === 'Tax Invoice');
                  if (existingInvoice) {
                    const success = await performAction(actionId);
                    if (success) reloadEditingRecord();
                    return false;
                  }
                }
              }}
            />

            {/* Modals & Dialogs Group */}
            <Dialog open={showingWoForm} onOpenChange={setShowingWoForm}>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-orange-600">
                    <FileText className="w-5 h-5" /> Receive Work Order
                  </DialogTitle>
                </DialogHeader>
                <div className="py-6 space-y-4">
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-semibold">Client Work Order ID</Label>
                    <Input
                      autoFocus
                      placeholder="e.g. WO/2026/088"
                      value={woId}
                      onChange={(e) => setWoId(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={() => setShowingWoForm(false)}>
                      Cancel
                    </Button>
                    <Button
                      className="bg-orange-500 text-white"
                      onClick={handleReceiveWorkOrder}
                      disabled={!woId}
                    >
                      Confirm
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            <Dialog open={showingMaterialForm} onOpenChange={setShowingMaterialForm}>
              <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Material Samples Input</DialogTitle>
                </DialogHeader>
                <MaterialInwardManager
                  initialJobId={editingRecord?.id}
                  initialJob={editingRecord}
                  onClose={() => setShowingMaterialForm(false)}
                  onSuccess={() => {
                    setShowingMaterialForm(false);
                    reloadEditingRecord();
                  }}
                />
              </DialogContent>
            </Dialog>

            <Dialog open={showingTechForm} onOpenChange={setShowingTechForm}>
              <DialogContent className="max-w-[1000px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Assign Technician</DialogTitle>
                </DialogHeader>
                <TechnicianAssignment
                  jobId={editingRecord.id}
                  onComplete={() => {
                    setShowingTechForm(false);
                    reloadEditingRecord();
                  }}
                />
              </DialogContent>
            </Dialog>

            <Dialog open={showingTestingForm} onOpenChange={setShowingTestingForm}>
              <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Testing Data Entry</DialogTitle>
                </DialogHeader>
                <TestingManager
                  initialJobId={editingRecord.id}
                  initialJobDetails={editingRecord}
                  initialSamples={jobSamples}
                  initialFieldTests={inwardFieldTests}
                  onClose={() => {
                    setShowingTestingForm(false);
                    reloadEditingRecord();
                  }}
                  onSave={reloadEditingRecord}
                />
              </DialogContent>
            </Dialog>

            <Dialog open={showingAuditLogs} onOpenChange={setShowingAuditLogs}>
              <DialogContent className="max-w-[800px] max-h-[80vh] flex flex-col">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-blue-600">
                    <FileText className="w-5 h-5" />
                    Job Audit Logs: {editingRecord.job_code}
                  </DialogTitle>
                </DialogHeader>
                <div className="flex-grow overflow-y-auto mt-4 pr-2">
                  {loadingLogs ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-3 text-gray-400">
                      <Loader2 className="w-8 h-8 animate-spin" />
                      <p className="text-xs font-medium uppercase tracking-widest">
                        Loading Logs...
                      </p>
                    </div>
                  ) : auditLogs.length > 0 ? (
                    <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                          <tr>
                            <th className="p-2.5 font-bold">Date & Time</th>
                            <th className="p-2.5 font-bold">User</th>
                            <th className="p-2.5 font-bold">Transition</th>
                            <th className="p-2.5 font-bold">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-border">
                          {auditLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors">
                              <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                {new Date(log.created_at).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </td>
                              <td className="p-2.5 text-gray-800 dark:text-foreground">
                                {log.users?.full_name || log.users?.username || '-'}
                              </td>
                              <td className="p-2.5">
                                <div className="flex items-center gap-2 text-sm">
                                  <span className="text-gray-600 dark:text-muted-foreground">
                                    {getStatusLabel(log.from_state)}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                                  <span className="font-bold text-primary">
                                    {getStatusLabel(log.to_state)}
                                  </span>
                                </div>
                              </td>
                              <td className="p-2.5 text-gray-600 dark:text-muted-foreground italic">{log.remarks || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 gap-3 text-gray-400">
                      <AlertCircle className="w-8 h-8 opacity-20" />
                      <p className="text-xs font-medium uppercase tracking-widest italic">
                        No logs found for this job.
                      </p>
                    </div>
                  )}
                </div>
                {/* <div className="mt-2 flex justify-end">
                                    <Button onClick={() => setShowingAuditLogs(false)} className="rounded-xl px-8 h-10">
                                        Close
                                    </Button>
                                </div> */}
              </DialogContent>
            </Dialog>

            {/* Linked Documents Summary */}
            {(canModify || isAnalyst) &&
              linkedDocs.length > 0 &&
              (() => {
                const visibleDocs = canModify
                  ? linkedDocs
                  : linkedDocs.filter((d) => d.document_type === 'Report');
                if (visibleDocs.length === 0) return null;
                return (
                  <div className="p-4 bg-white rounded-sm border border-gray-100 shadow-sm">
                    <h4 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
                      <FileText className="w-4 h-4" /> Job Documents
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {visibleDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3 bg-gray-50/50 dark:bg-muted/30 rounded-xl border border-gray-100 dark:border-border flex items-center justify-between group hover:bg-gray-50 dark:hover:bg-muted/50 hover:border-primary/30 transition-all cursor-pointer"
                          onClick={() => {
                            if (doc.document_type === 'Report' && doc.content) {
                              setReportPreviewData(doc.content);
                              setShowingReportPreview(true);
                            } else {
                              navigate(`/doc/${encodeId(doc.id)}`);
                            }
                          }}
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-primary uppercase tracking-wider">
                              {doc.document_type}
                            </div>
                            <div className="font-mono text-sm font-bold text-gray-800 dark:text-foreground">
                              {doc.document_type === 'Quotation'
                                ? (doc.version && doc.version > 1 ? `${doc.quote_number}/R${doc.version - 1}` : doc.quote_number)
                                : doc.quote_number}
                            </div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-primary" />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
          </div>
        )}

        {/* Main Content Sections */}
        <div className="space-y-10 !mt-2">
          <div
            className={cn(
              'bg-white p-4 rounded-sm border border-gray-100 shadow-sm',
              canModify ? 'block' : 'hidden'
            )}
          >
            <div className="space-y-6">
              <h3 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider">
                Client Details
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="space-y-2 md:col-span-2">
                  <Label className="text-sm font-bold text-gray-700 dark:text-gray-200">Client</Label>
                  {canModify ? (
                    <ReactSelect
                      className="mt-1 text-sm font-normal"
                      classNamePrefix="react-select"
                      options={clients.map((c) => ({ value: c.id, label: c.client_name || c.clientName || '' }))}
                      value={(() => {
                        const selectedClientId = editingRecord.client_id;
                        const selectedClientName = editingRecord.client_name || editingRecord.clients?.client_name;

                        if (selectedClientId) {
                          const foundClient = clients.find((c) => String(c.id) === String(selectedClientId));
                          if (foundClient) {
                            return { value: foundClient.id, label: foundClient.client_name || foundClient.clientName || '' };
                          }
                        }

                        if (selectedClientName) {
                          const foundClient = clients.find(
                            (c) => (c.client_name || c.clientName || '').trim().toLowerCase() === selectedClientName.trim().toLowerCase()
                          );
                          if (foundClient) {
                            return { value: foundClient.id, label: foundClient.client_name || foundClient.clientName || '' };
                          }
                          return { value: '', label: selectedClientName };
                        }

                        return null;
                      })()}
                      onChange={(option) => {
                        const selectedClient = clients.find((c) => String(c.id) === String(option?.value));
                        setEditingRecord({
                          ...editingRecord,
                          client_id: option ? option.value : null,
                          client_name: selectedClient ? (selectedClient.client_name || selectedClient.clientName) : (option ? option.label : ''),
                          clients: selectedClient || editingRecord.clients,
                        });
                      }}
                      placeholder="Search Clients..."
                      isSearchable
                      isClearable
                      // isDisabled={!isAdmin()}
                      styles={themedReactSelectStyles({
                        minHeight: '40px',
                        borderRadius: '0.75rem',
                        fontSize: '0.875rem',
                      })}
                    />
                  ) : (
                    <p className="text-sm font-normal h-10 flex items-center px-4 bg-gray-50/50 dark:bg-muted/20 border border-gray-100 dark:border-border rounded-xl text-gray-800 dark:text-foreground">
                      {editingRecord.clients?.client_name || editingRecord.client_name || ''}
                    </p>
                  )}
                </div>
                {!isAddingNew && editingRecord.work_order_id && (
                  <div className="space-y-2">
                    <Label className="text-sm font-bold text-gray-700 dark:text-gray-200">Work Order ID</Label>
                    {!canModify && (
                      <p className="text-sm font-normal h-10 flex items-center px-4 bg-gray-50/50 dark:bg-muted/20 border border-gray-100 dark:border-border rounded-xl text-gray-800 dark:text-foreground">
                        {editingRecord.work_order_id || ''}
                      </p>
                    )}
                    {canModify && (
                      <Input
                        className="text-sm font-normal h-10 border-gray-200 dark:border-border rounded-xl bg-white dark:bg-card text-gray-800 dark:text-foreground"
                        value={editingRecord.work_order_id || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, work_order_id: e.target.value })
                        }
                        placeholder="e.g. WO/2026/088"
                      />
                    )}
                  </div>
                )}
                <div className="space-y-2 md:col-span-2 lg:col-span-3">
                  <Label className="text-sm font-bold text-gray-700 dark:text-gray-200">Project Name</Label>
                  {!canModify && (
                    <p className="text-sm font-normal min-h-20 flex items-start px-4 py-3 bg-gray-50/50 dark:bg-muted/20 border border-gray-100 dark:border-border rounded-xl text-gray-800 dark:text-foreground whitespace-pre-wrap">
                      {editingRecord.project_name || ''}
                    </p>
                  )}
                  {canModify && (
                    <Textarea
                      className="text-sm font-normal min-h-24 border-gray-200 dark:border-border rounded-xl bg-white dark:bg-card text-gray-800 dark:text-foreground"
                      value={editingRecord.project_name || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, project_name: e.target.value })
                      }
                      placeholder="Enter project name"
                    />
                  )}
                </div>
                <div className="space-y-2 md:col-span-2 lg:col-span-3">
                  <Label className="text-sm font-bold text-gray-700 dark:text-gray-200">Project Address</Label>
                  {!canModify && (
                    <p className="text-sm font-normal h-10 flex items-center px-4 bg-gray-50/50 dark:bg-muted/20 border border-gray-100 dark:border-border rounded-xl text-gray-800 dark:text-foreground">
                      {editingRecord.project_address || ''}
                    </p>
                  )}
                  {canModify && (
                    <Input
                      className="text-sm font-normal h-10 border-gray-200 dark:border-border rounded-xl bg-white dark:bg-card text-gray-800 dark:text-foreground"
                      value={editingRecord.project_address || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, project_address: e.target.value })
                      }
                      placeholder="Enter project address"
                    />
                  )}
                </div>
                <div className="flex items-center space-x-2 md:col-span-2 lg:col-span-3">
                  <Checkbox
                    id="is-nabl-project"
                    checked={Boolean(editingRecord.is_nabl_project)}
                    onCheckedChange={(checked) =>
                      setEditingRecord({ ...editingRecord, is_nabl_project: Boolean(checked) })
                    }
                    disabled={!canModify}
                  />
                  <Label
                    htmlFor="is-nabl-project"
                    className="text-sm font-bold text-gray-700 dark:text-gray-200 cursor-pointer select-none"
                  >
                    NABL Project
                  </Label>
                </div>
                {!isAddingNew && editingRecord?.id && (
                  <div className="md:col-span-2 lg:col-span-3 pt-2 border-t border-gray-100 dark:border-border flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {editingRecord.site_layout_image ? (
                        <img
                          src={editingRecord.site_layout_image}
                          alt="Site Layout Preview"
                          onClick={() => setSiteLayoutModalJob(editingRecord)}
                          className="w-12 h-16 object-contain rounded-md border border-gray-200 bg-white p-0.5 cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all"
                          title="Click to preview, scale, rotate, or replace"
                        />
                      ) : (
                        <div className="w-12 h-16 rounded-md border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
                          Site Layout Image (Annexure-I)
                        </p>
                        <p className="text-xs text-gray-500 dark:text-muted-foreground">
                          {editingRecord.site_layout_image
                            ? 'Uploaded — will appear horizontally & vertically centered in the PDF report.'
                            : 'No site layout uploaded yet. Upload an image to include it in the report.'}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSiteLayoutModalJob(editingRecord)}
                      className="h-9 px-3.5 text-xs font-semibold rounded-lg"
                    >
                      <Upload className="w-3.5 h-3.5 mr-1.5" />
                      Upload Site Layout
                    </Button>
                  </div>
                )}
                <div className="md:col-span-2 lg:col-span-3 pt-2 border-t border-gray-100 dark:border-border flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {Array.isArray(editingRecord.site_photos) && editingRecord.site_photos.length > 0 ? (
                      <div className="flex items-center gap-1.5">
                        {editingRecord.site_photos.slice(0, 3).map((p, pIdx) => (
                          <img
                            key={p.id || pIdx}
                            src={p.image || p}
                            alt={p.caption || `Site Photo ${pIdx + 1}`}
                            onClick={() => setSitePhotosModalJob(editingRecord)}
                            className="w-14 h-11 object-cover rounded-md border border-gray-200 bg-white cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all"
                            title={p.caption || `Image ${pIdx + 1} — click to edit`}
                          />
                        ))}
                        {editingRecord.site_photos.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setSitePhotosModalJob(editingRecord)}
                            className="w-11 h-11 rounded-md border border-gray-200 bg-gray-50 text-xs font-bold text-gray-600 hover:bg-gray-100"
                          >
                            +{editingRecord.site_photos.length - 3}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="w-14 h-11 rounded-md border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400 shrink-0">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
                        Site Photos (Annexure-IV)
                      </p>
                      <p className="text-xs text-gray-500 dark:text-muted-foreground">
                        {Array.isArray(editingRecord.site_photos) && editingRecord.site_photos.length > 0
                          ? `${editingRecord.site_photos.length} photo${editingRecord.site_photos.length === 1 ? '' : 's'} uploaded — rendered 2 per page centered in Annexure IV.`
                          : 'Upload sample/core & site photographs with custom captions for Annexure IV.'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSitePhotosModalJob(editingRecord || { id: null, site_photos: [] })}
                    className="h-9 px-3.5 text-xs font-semibold rounded-lg"
                  >
                    <Camera className="w-3.5 h-3.5 mr-1.5" />
                    Upload Site Photos
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {!isAddingNew && (
            <>
              {/* Quotation Summary */}
              {linkedDocs.find((d) => d.document_type === 'Quotation') && (
                <div className="bg-white !mt-2 rounded-2xl shadow-sm bg-white p-4 rounded-sm border border-gray-100 shadow-sm block">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider flex items-center gap-2 ">
                      <FileText className="w-4 h-4" /> Quotation Summary
                    </h3>
                    {canModify && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const qDoc = linkedDocs.find((d) => d.document_type === 'Quotation');
                          if (qDoc) {
                            navigate(`/doc/${encodeId(qDoc.id)}`);
                          }
                        }}
                        className="h-8 text-sm font-medium text-primary hover:bg-primary/5"
                      >
                        <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> View Full Document
                      </Button>
                    )}
                  </div>
                  <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                        <tr>
                          <th className="p-2.5 font-bold">Description</th>
                          <th className="p-2.5 font-bold text-center">Qty</th>
                          <th className="p-2.5 font-bold text-center">Unit</th>
                          <th className="p-2.5 font-bold text-right">Unit Price</th>
                          <th className="p-2.5 font-bold text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-border">
                        {(
                          linkedDocs.find((d) => d.document_type === 'Quotation')?.content?.items ||
                          []
                        ).map((item, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors">
                            <td className="p-2.5 font-normal text-gray-800 dark:text-foreground whitespace-pre-wrap">
                              {item.description}
                            </td>
                            <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{item.qty}</td>
                            <td className="p-2.5 text-center text-gray-600 dark:text-muted-foreground">{item.unit}</td>
                            <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground tabular-nums">
                              ₹{Number(item.price || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-gray-900 dark:text-foreground tabular-nums">
                              ₹{Number(item.total || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-gray-50/50 dark:bg-muted/20">
                          <td
                            colSpan="4"
                            className="p-2.5 text-right font-bold text-gray-700 dark:text-foreground"
                          >
                            Grand Total (Incl. Tax)
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-gray-900 dark:text-foreground tabular-nums">
                            ₹
                            {Number(
                              linkedDocs.find((d) => d.document_type === 'Quotation')?.content
                                ?.grand_total || 0
                            ).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Materials Summary */}
              {Object.values(WORKFLOW_STATES).indexOf(editingRecord.status) >=
                Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.MATERIAL_RECEIVED) && (
                <div className="bg-white !mt-2 rounded-2xl shadow-sm bg-white p-4 rounded-sm border border-gray-100 shadow-sm block">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                      <Package className="w-4 h-4" /> Material Inward Details
                    </h3>
                    {canModify && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowingMaterialForm(true)}
                        className="h-8 text-sm font-medium"
                      >
                        <Edit className="w-3.5 h-3.5 mr-1.5" /> Edit Entries
                      </Button>
                    )}
                  </div>
                  {loadingJobSamples ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-primary mb-2" />
                      <p className="text-xs text-gray-500 font-medium">Loading material inward details...</p>
                    </div>
                  ) : jobSamples.length === 0 ? (
                    inwardFieldTests && inwardFieldTests.length > 0 ? (
                      <div className="p-4 border dark:border-border rounded-xl bg-gray-50/50 dark:bg-card space-y-3">
                        <div className="flex items-center justify-between border-b dark:border-border pb-2">
                          <div className="flex items-center gap-2">
                            <ClipboardList className="w-4 h-4 text-primary" />
                            <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                              Field Tests (No Material Samples Required)
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              {inwardFieldTests.length} tests
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                          {inwardFieldTests.map((testName, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-2.5 p-2.5 px-3 rounded-lg bg-white dark:bg-muted/40 border border-gray-200/80 dark:border-border text-xs text-gray-800 dark:text-gray-200 shadow-xs"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                              <span className="font-medium leading-relaxed">{testName}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-8 px-4 border border-dashed rounded-xl bg-gray-50/50 text-gray-500 text-sm flex flex-col items-center gap-2">
                        <Package className="w-8 h-8 text-gray-300" />
                        <p>No material samples needed or registered for this job.</p>
                      </div>
                    )
                  ) : (
                    <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                          <tr>
                            <th className="p-2.5 font-bold">Code</th>
                            <th className="p-2.5 font-bold">Material Type</th>
                            <th className="p-2.5 font-bold">Description</th>
                            <th className="p-2.5 font-bold text-center">Qty</th>
                            <th className="p-2.5 font-bold text-right">Date</th>
                            <th className="p-2.5 font-bold text-right">Collected By</th>
                            <th className="p-2.5 font-bold text-right">Collected At</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-border">
                          {jobSamples.map((s, i) => (
                            <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors">
                              <td className="p-2.5 font-bold text-gray-900 dark:text-foreground">{s.sample_code}</td>
                              <td className="p-2.5 text-gray-800 dark:text-foreground">
                                {materials.find((m) => String(m.id) === String(s.material_type))
                                  ?.name ||
                                  s.material_type ||
                                  '-'}
                              </td>
                              <td className="p-2.5 text-gray-600 dark:text-muted-foreground">{s.sample_description || '-'}</td>
                              <td className="p-2.5 text-center font-mono text-gray-700 dark:text-foreground">{s.quantity}</td>
                              <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground">{s.received_date || '-'}</td>
                              <td className="p-2.5 text-right text-gray-600 dark:text-muted-foreground">
                                {s.users?.full_name || '-'}
                              </td>
                              <td className="p-2.5 text-right text-gray-600 dark:text-muted-foreground">
                                {s.collection_centers?.name || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {Object.values(WORKFLOW_STATES).indexOf(editingRecord.status) >=
                Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.TECHNICIANS_ASSIGNED) && (
                <div className="bg-white !mt-2 rounded-2xl shadow-sm bg-white p-4 rounded-sm border border-gray-100 shadow-sm block">
                  {(canModify || user?.role === ROLES.MRO.slug) && (
                    <div className="flex justify-between items-center mb-6">
                      <h3 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <UserPlus className="w-4 h-4" /> Technician Assignments
                      </h3>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowingTechForm(true)}
                        className="h-8 text-sm font-medium"
                      >
                        <Edit className="w-3.5 h-3.5 mr-1.5" /> Edit Assignments
                      </Button>
                    </div>
                  )}
                  {loadingTechAssignments ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-primary mb-2" />
                      <p className="text-xs text-gray-500 font-medium">Loading technician assignments...</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                          <tr>
                            <th className="p-2.5 font-bold">Assigned Technician</th>
                            <th className="p-2.5 font-bold">Assigned Test Parameters / Department</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-border">
                          {techAssignments.map((a, i) => (
                            <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors">
                              <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                {a.full_name || a.username}
                              </td>
                              <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                {a.assigned_tests ? (
                                  <div className="flex flex-wrap gap-1">
                                    {a.assigned_tests.split(',').map((t, idx) => (
                                      <span key={idx} className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-0.5 rounded-md dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                        {t.trim()}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="italic text-gray-400 dark:text-muted-foreground">All Department / Job Tests</span>
                                )}
                              </td>
                            </tr>
                          ))}
                          {techAssignments.length === 0 && (
                            <tr>
                              <td colSpan={2} className="p-2.5 text-gray-500 dark:text-muted-foreground italic">
                                No technician assigned yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Testing Data */}
              {Object.values(WORKFLOW_STATES).indexOf(editingRecord.status) >=
                Object.values(WORKFLOW_STATES).indexOf(WORKFLOW_STATES.UNDER_TESTING) && (
                <div className="bg-white !mt-2 rounded-2xl bg-white p-4 rounded-sm border border-gray-100 shadow-sm block">
                  <h3 className="text-sm font-bold text-gray-500 dark:text-muted-foreground uppercase tracking-wider mb-6 flex items-center gap-2">
                    <Package className="w-4 h-4" /> Testing Data
                  </h3>
                  <TestingManager
                    key={`${editingRecord.id}-${jobDetailRefreshKey}`}
                    initialJobId={editingRecord.id}
                    initialJobDetails={editingRecord}
                    initialSamples={jobSamples}
                    initialFieldTests={inwardFieldTests}
                    onSave={reloadEditingRecord}
                    onLoadingChange={setLoadingTestingData}
                  />
                </div>
              )}
            </>
          )}
        </div>

        {canModify && (
          <div className="flex justify-end gap-3 pt-8 border-t">
            <Button
              variant="outline"
              className="h-10 px-4 text-sm font-medium rounded-lg dark:text-white"
              onClick={() => {
                // Close the edit view without saving
                setEditingRecord(null);
                setIsAddingNew(false);
                navigate('/jobs');
              }}
            >
              Cancel
            </Button>
            <Button
              className="h-10 px-4 text-sm font-medium rounded-lg bg-primary hover:bg-primary-dark shadow-lg shadow-primary/20 dark:text-white"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? <Loader2 className="animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{' '}
              Save Job Details
            </Button>
          </div>
        )}

        {showingReportPreview && reportPreviewData && (
          <ReportPreview
            formData={reportPreviewData}
            pdfUrl={reportPdfUrl}
            onClose={() => {
              setShowingReportPreview(false);
              setReportPdfUrl(null);
              if (!linkedDocs.find((d) => d.document_type === 'Report')) {
                generateReportActionRef.current = null;
              }
            }}
            onSave={generateReportActionRef.current ? handleSaveReport : undefined}
            isSaving={isSavingReport}
          />
        )}

        <SiteLayoutUploadModal
          open={Boolean(siteLayoutModalJob)}
          onOpenChange={(open) => !open && setSiteLayoutModalJob(null)}
          job={siteLayoutModalJob}
          onSaved={handleSiteLayoutSaved}
        />

        <SitePhotosUploadModal
          open={Boolean(sitePhotosModalJob)}
          onOpenChange={(open) => !open && setSitePhotosModalJob(null)}
          job={sitePhotosModalJob}
          initialPhotos={isAddingNew ? editingRecord?.site_photos || [] : null}
          onSaved={handleSitePhotosSaved}
        />
      </div>
    );
  }

  if (loading && records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Loading jobs...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              placeholder="Search by Job ID or Client..."
              className="pl-10 w-full h-10 text-sm bg-gray-50/50 border-gray-200 rounded-xl focus:ring-primary focus:border-primary transition-all shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              {canModify && (
                <Button
                  onClick={() => {
                    setEditingRecord({
                      status: WORKFLOW_STATES.JOB_CREATED,
                      project_name: '',
                      client_id: '',
                      is_nabl_project: false,
                      site_photos: [],
                    });
                    setIsAddingNew(true);
                  }}
                  className="bg-primary hover:bg-primary-dark text-white h-10 px-6 rounded-xl shadow-sm text-sm font-semibold shrink-0"
                >
                  <Plus className="w-4 h-4 mr-2" /> New Job
                </Button>
              )}
            </TooltipTrigger>
            <TooltipContent className="bg-gray-900 text-white border-gray-800">
              <p className="text-xs">Create a new testing job for a client</p>
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Filters and Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={showFilters ? 'secondary' : 'outline'}
                  onClick={() => setShowFilters(!showFilters)}
                  className={`h-10 px-4 rounded-xl transition-all border-gray-200 ${showFilters ? 'bg-primary/10 text-primary border-primary/20' : 'bg-gray-50/50'}`}
                >
                  <Filter className="w-4 h-4 mr-2" />
                  <span className="text-sm font-bold uppercase tracking-widest leading-none">
                    Filters
                  </span>
                  {(filterStatus !== 'all' ||
                    filterByCreator !== 'all' ||
                    filterByClient !== 'all' ||
                    filterByNabl !== 'all' ||
                    filterDateStart ||
                    filterDateEnd) && (
                    <Badge className="ml-2 bg-primary text-white scale-75">!</Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="bg-gray-900 text-white border-gray-800">
                <p className="text-xs">Show advanced filtering options</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={downloadCSV}
                  disabled={filteredRecords.length === 0}
                  className="hidden h-10 px-4 rounded-xl border-gray-200 bg-gray-50/50 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-all text-sm font-bold uppercase tracking-widest leading-none"
                >
                  <Download className="w-4 h-4 mr-2" />
                  <span>Export CSV</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent className="bg-gray-900 text-white border-gray-800">
                <p className="text-xs">Download filtered jobs as CSV</p>
              </TooltipContent>
            </Tooltip>

            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-400 uppercase tracking-widest leading-none">
                Sort
              </span>
              <Select value={sortField} onValueChange={setSortField}>
                <SelectTrigger className="w-40 h-10 text-sm bg-gray-50/50 border-gray-200 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="created_at">Date Created</SelectItem>
                  <SelectItem value="job_code">Job Code</SelectItem>
                  <SelectItem value="client_name">Client Name</SelectItem>
                  <SelectItem value="quotationAmount">Amount</SelectItem>
                </SelectContent>
              </Select>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-10 w-10 border-gray-200 bg-gray-50/50 rounded-lg"
                    onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  >
                    {sortOrder === 'asc' ? (
                      <SortAsc className="w-4 h-4" />
                    ) : (
                      <SortDesc className="w-4 h-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">
                    Toggle {sortOrder === 'asc' ? 'Descending' : 'Ascending'} Sort
                  </p>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="text-sm text-gray-500 font-bold uppercase tracking-widest">
            Showing{' '}
            <span className="text-primary">
              {totalRecords === 0 ? 0 : startIndex + 1}–
              {Math.min(endIndex, totalRecords)}
            </span>{' '}
            of <span className="text-primary">{totalRecords}</span> Jobs
          </div>
        </div>

        {/* Advanced Filters Panel */}
        {showFilters && (
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center">
                <Filter className="w-4 h-4 mr-2 text-primary" />
                Advanced Filters
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetAll}
                className="text-xs text-gray-400 hover:text-red-500 font-bold uppercase tracking-widest"
              >
                <X className="w-3 h-3 mr-1" /> Reset All
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Status
                </Label>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-full h-10 text-sm bg-gray-50 border-transparent rounded-xl">
                    <SelectValue placeholder="All States" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All States</SelectItem>
                    {Object.entries(workflow.states).map(([id, s]) => (
                      <SelectItem key={id} value={id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Quick Date
                </Label>
                <Select value={datePreset} onValueChange={applyDatePreset}>
                  <SelectTrigger className="w-full h-10 text-sm bg-gray-50 border-transparent rounded-xl">
                    <SelectValue placeholder="Custom" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="custom">Custom Range</SelectItem>
                    <SelectItem value="this_month">This Month</SelectItem>
                    <SelectItem value="last_month">Last Month</SelectItem>
                    <SelectItem value="ytd">Year to Date (YTD)</SelectItem>
                    <SelectItem value="this_year">This Year</SelectItem>
                    <SelectItem value="last_year">Last Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  From Date
                </Label>
                <AppDatePicker
                  value={filterDateStart}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => {
                    setFilterDateStart(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="h-10 text-sm bg-gray-50 border-transparent rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  To Date
                </Label>
                <AppDatePicker
                  value={filterDateEnd}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => {
                    setFilterDateEnd(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="h-10 text-sm bg-gray-50 border-transparent rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Created By
                </Label>
                <Select value={filterByCreator} onValueChange={setFilterByCreator}>
                  <SelectTrigger className="w-full h-10 text-sm bg-gray-50 border-transparent rounded-xl">
                    <SelectValue placeholder="All Users" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    {creators.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* Client Filter */}
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Client
                </Label>
                <ReactSelect
                  value={
                    filterByClient === 'all'
                      ? { value: 'all', label: 'All Clients' }
                      : {
                          value: filterByClient,
                          label:
                            clients.find((c) => String(c.id) === filterByClient)?.client_name ||
                            filterByClient,
                        }
                  }
                  onChange={(selectedOption) => setFilterByClient(selectedOption.value)}
                  options={[
                    { value: 'all', label: 'All Clients' },
                    ...clients.map((c) => ({ value: String(c.id), label: c.client_name })),
                  ]}
                  isSearchable
                  isClearable={false}
                  placeholder="All Clients"
                  styles={themedReactSelectStyles()}
                  className="text-sm w-full"
                  classNamePrefix="react-select"
                  menuPortalTarget={document.body}
                  menuPosition={'fixed'}
                />
              </div>
              {/* NABL Project Filter */}
              <div className="space-y-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  NABL Project
                </Label>
                <Select value={filterByNabl} onValueChange={setFilterByNabl}>
                  <SelectTrigger className="w-full h-10 text-sm bg-gray-50 border-transparent rounded-xl">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="true">Yes</SelectItem>
                    <SelectItem value="false">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pagination Controls - Top */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-2 px-4 rounded-xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-widest leading-none">
            Items
          </span>
          <Select
            value={itemsPerPage.toString()}
            onValueChange={(value) => {
              setItemsPerPage(Number(value));
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="w-20 h-9 text-xs bg-gray-50/50 border-gray-200 rounded-lg">
              <SelectValue className="text-xs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10" className="text-xs">
                10
              </SelectItem>
              <SelectItem value="25" className="text-xs">
                25
              </SelectItem>
              <SelectItem value="50" className="text-xs">
                50
              </SelectItem>
              <SelectItem value="100" className="text-xs">
                100
              </SelectItem>
            </SelectContent>
          </Select>
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest leading-none border-l pl-3 ml-1">
            Showing {totalRecords === 0 ? 0 : startIndex + 1}-
            {Math.min(endIndex, totalRecords)} of {totalRecords}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="h-8 px-3 text-[10px] font-bold uppercase tracking-widest border-gray-200 bg-gray-50/50 rounded-lg disabled:opacity-50"
          >
            Prev
          </Button>
          <div className="bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">
            <span className="text-[10px] font-black text-primary uppercase tracking-tighter">
              Page {currentPage} / {totalPages || 1}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="h-8 px-3 text-[10px] font-bold uppercase tracking-widest border-gray-200 bg-gray-50/50 rounded-lg disabled:opacity-50"
          >
            Next
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Job Code
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Client & Project Name
                </th>
                <th className="text-center py-3 px-2 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  NABL Project
                </th>
                <th className="text-right py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Amount
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Created On
                </th>
                <th className="text-left py-3 px-2 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Created By
                </th>
                <th className="text-center py-3 px-2 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Status
                </th>
                <th className="text-center py-3 px-2 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-20 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                      <p className="text-muted-foreground">Loading jobs...</p>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    No jobs found.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <td className="py-4 px-3 align-top whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-gray-700">
                        {r.job_code}
                      </div>
                    </td>
                    <td className="py-4 px-3 align-top">
                      <div className="font-semibold text-gray-900 break-words">
                        {r.client_name || r.clients?.client_name || '-'}
                      </div>
                      {r.project_name && (
                        <div
                          className="mt-1 text-xs text-gray-500 break-words whitespace-normal"
                          title={r.project_name}
                        >
                          {r.project_name}
                        </div>
                      )}
                      {(r.gstin || r.clients?.gstin) && (
                        <div className="mt-2 text-[10px] text-gray-400 break-all">
                          GSTIN: {r.gstin || r.clients?.gstin}
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-2 text-center whitespace-nowrap align-top">
                      {r.is_nabl_project ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800">
                          Yes
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700">
                          No
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-3 text-right whitespace-nowrap align-top">
                      {r.quotationAmount != null ? (
                        <span className="font-bold text-gray-900 tabular-nums">
                          <Rupee />
                          {Math.floor(r.quotationAmount).toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-gray-300 font-bold">—</span>
                      )}
                    </td>
                    <td className="py-4 px-3 whitespace-nowrap text-gray-600 align-top">
                      {safeFormatDate(r.created_at)}
                    </td>
                    <td className="py-4 px-2 whitespace-nowrap text-gray-600 align-top">
                      <span className="font-semibold text-gray-700">
                        {r.created_by_name || '-'}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-center whitespace-nowrap align-top">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${getStatusBadgeClasses(r.status)}`}
                      >
                        {getStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="py-4 px-2 align-top">
                      <div className="flex justify-center items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn(
                                'h-7 px-2 text-[11px] font-medium whitespace-nowrap',
                                r.has_site_layout
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-gray-200 text-gray-700 hover:bg-gray-100'
                              )}
                              onClick={() => setSiteLayoutModalJob(r)}
                            >
                              <Upload className="w-3 h-3 mr-1" />
                              Upload Site Layout
                              {r.has_site_layout && (
                                <CheckCircle2 className="w-3 h-3 ml-1 text-emerald-600" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">
                              {r.has_site_layout
                                ? 'Site layout uploaded — click to preview, scale, rotate, or replace'
                                : 'Upload, scale & rotate site layout image for report'}
                            </p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn(
                                'h-7 px-2 text-[11px] font-medium whitespace-nowrap',
                                (r.site_photos_count || 0) > 0
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-gray-200 text-gray-700 hover:bg-gray-100'
                              )}
                              onClick={() => setSitePhotosModalJob(r)}
                            >
                              <Camera className="w-3 h-3 mr-1" />
                              Upload Site Photos
                              {(r.site_photos_count || 0) > 0 && (
                                <span className="ml-1 px-1.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                                  {r.site_photos_count}
                                </span>
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">
                              {(r.site_photos_count || 0) > 0
                                ? `${r.site_photos_count} site photo(s) uploaded — click to manage`
                                : 'Upload, scale, rotate & caption site photos for Annexure IV'}
                            </p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => navigate(`/jobs/${encodeId(r.id)}`)}
                            >
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Job</p>
                          </TooltipContent>
                        </Tooltip>

                        {isAdmin() && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50"
                                onClick={() => handleDeleteClick(r)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-gray-900 text-white border-gray-800">
                              <p className="text-xs">Delete this job</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog
        open={deleteConfirmation.isOpen}
        onOpenChange={(isOpen) =>
          !isOpen && setDeleteConfirmation({ isOpen: false, jobId: null, jobCode: '' })
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center text-red-600">
              <AlertCircle className="w-5 h-5 mr-2" />
              Delete Job?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete job{' '}
              <span className="font-semibold text-gray-900">{deleteConfirmation.jobCode}</span>?
              This action cannot be undone and will remove all associated records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Yes, Delete It
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SiteLayoutUploadModal
        open={Boolean(siteLayoutModalJob)}
        onOpenChange={(open) => !open && setSiteLayoutModalJob(null)}
        job={siteLayoutModalJob}
        onSaved={handleSiteLayoutSaved}
      />

      <SitePhotosUploadModal
        open={Boolean(sitePhotosModalJob)}
        onOpenChange={(open) => !open && setSitePhotosModalJob(null)}
        job={sitePhotosModalJob}
        onSaved={handleSitePhotosSaved}
      />
    </div>
  );
};

export default JobsManager;
