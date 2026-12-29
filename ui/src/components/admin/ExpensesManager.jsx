import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Save,
  Search,
  AlertCircle,
  IndianRupee,
  Calendar,
  User,
  SortAsc,
  SortDesc,
  Filter,
  X,
  Download,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useExpenses } from '@/contexts/ExpensesContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, authFetch } from '@/lib/apiClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppDatePicker } from '@/components/ui/AppDatePicker';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import Rupee from '../Rupee';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const ExpensesManager = ({ id }) => {
  const { expenses, addExpense, updateExpense, deleteExpense, loading } = useExpenses();
  const { user } = useAuth();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = React.useState('');
  const [editingExpense, setEditingExpense] = React.useState(null);
  const [isAddingNew, setIsAddingNew] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = React.useState({
    isOpen: false,
    expenseId: null,
    description: '',
  });

  const [currentPage, setCurrentPage] = React.useState(1);
  const [itemsPerPage, setItemsPerPage] = React.useState(10);
  const [sortField, setSortField] = React.useState('date');
  const [sortOrder, setSortOrder] = React.useState('desc');

  // Advanced Filters State
  const [filterByCreator, setFilterByCreator] = React.useState('all');
  const [filterDateStart, setFilterDateStart] = React.useState('');
  const [filterDateEnd, setFilterDateEnd] = React.useState('');
  const [datePreset, setDatePreset] = React.useState('custom');
  const [showFilters, setShowFilters] = React.useState(false);

  const [records, setRecords] = React.useState([]);
  const [totalRecords, setTotalRecords] = React.useState(0);
  const [totalAmount, setTotalAmount] = React.useState(0);
  const [summaryRefresh, setSummaryRefresh] = React.useState(0);
  const [loadingRecords, setLoadingRecords] = React.useState(false);
  const [usersList, setUsersList] = React.useState([]);

  React.useEffect(() => {
    const fetchUsers = async () => {
      try {
        const { data } = await apiClient.from('user_options').select('id, full_name');
        if (data) setUsersList(data);
      } catch (e) {
        console.warn('Failed to fetch users:', e);
      }
    };
    fetchUsers();
  }, []);

  const creators = React.useMemo(() => {
    const names = usersList.map((u) => u.full_name).filter(Boolean);
    const recordNames = (records || []).map((e) => e.createdBy).filter(Boolean);
    return Array.from(new Set([...names, ...recordNames])).sort();
  }, [usersList, records]);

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

  const fetchRecords = React.useCallback(async () => {
    setLoadingRecords(true);
    try {
      const from = (currentPage - 1) * itemsPerPage;
      const to = from + itemsPerPage - 1;

      let query = apiClient
        .from('expenses')
        .select('*')
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (searchTerm) {
        query = query.ilike('q', searchTerm);
      }
      if (filterDateStart) {
        query = query.gte('date', filterDateStart);
      }
      if (filterDateEnd) {
        query = query.lte('date', filterDateEnd);
      }
      if (filterByCreator && filterByCreator !== 'all') {
        query = query.eq('created_by', filterByCreator);
      }

      const { data: rawExpenses, count, error } = await query;
      if (error) throw error;

      if (rawExpenses) {
        let expList = rawExpenses;
        const userIds = [...new Set(expList.map((e) => e.created_by).filter(Boolean))];
        if (userIds.length > 0) {
          const { data: uData } = await apiClient
            .from('user_options')
            .select('id, full_name')
            .in('id', userIds);

          if (uData) {
            const userMap = new Map(uData.map((u) => [u.id, u]));
            expList = expList.map((e) => ({
              ...e,
              users: userMap.get(e.created_by) || null,
            }));
          }
        }
        setRecords(
          expList.map((e) => ({
            ...e,
            id: e.id,
            description: e.description || '',
            amount: Number(e.amount) || 0,
            date: e.date || new Date().toISOString().split('T')[0],
            remarks: e.remarks || '',
            projectName: e.project_name || '',
            siteAddress: e.site_address || '',
            createdBy: e.users?.full_name || e.created_by_name || 'Unknown',
            createdById: e.created_by,
            createdAt: e.created_at || new Date().toISOString(),
            paidBy: e.paid_by || '',
          }))
        );
      } else {
        setRecords([]);
      }
      setTotalRecords(count != null ? count : (rawExpenses ? rawExpenses.length : 0));
    } catch (err) {
      console.error('Fetch Expenses Error:', err);
    } finally {
      setLoadingRecords(false);
    }
  }, [currentPage, itemsPerPage, sortField, sortOrder, searchTerm, filterDateStart, filterDateEnd, filterByCreator]);

  React.useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  React.useEffect(() => {
    let isCurrent = true;
    const params = new URLSearchParams();
    if (searchTerm) params.set('q', searchTerm);
    if (filterDateStart) params.set('date_from', filterDateStart);
    if (filterDateEnd) params.set('date_to', filterDateEnd);
    if (filterByCreator && filterByCreator !== 'all') params.set('created_by', filterByCreator);

    authFetch(`/api/expenses/summary?${params.toString()}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP error ${response.status}`);
        return response.json();
      })
      .then(({ total_amount }) => {
        if (isCurrent) setTotalAmount(Number(total_amount) || 0);
      })
      .catch((error) => {
        console.error('Fetch Expenses Summary Error:', error);
      });

    return () => {
      isCurrent = false;
    };
  }, [searchTerm, filterDateStart, filterDateEnd, filterByCreator, summaryRefresh]);

  const resetFilters = () => {
    setFilterByCreator('all');
    setFilterDateStart('');
    setFilterDateEnd('');
    setDatePreset('custom');
    setSearchTerm('');
  };

  const totalPages = Math.ceil(totalRecords / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalRecords);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterByCreator, filterDateStart, filterDateEnd]);

  const handleEdit = (expense) => {
    setEditingExpense({ ...expense });
    setIsAddingNew(false);
  };

  React.useEffect(() => {
    if (id && expenses.length > 0) {
      const expense = expenses.find((e) => String(e.id) === String(id));
      if (expense) {
        handleEdit(expense);
      }
    }
  }, [id, expenses]);

  const handleAddNew = () => {
    setEditingExpense({
      description: '',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      remarks: '',
      projectName: '',
      siteAddress: '',
      paidBy: '',
      createdBy: user?.fullName || 'Admin',
      createdById: user?.id,
    });
    setIsAddingNew(true);
  };

  const handleSave = async () => {
    if (!editingExpense.description || !editingExpense.amount || !editingExpense.date) {
      toast({
        title: 'Validation Error',
        description: 'Description, Amount and Date are required.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (isAddingNew) {
        await addExpense(editingExpense);
        toast({ title: 'Expense Added', description: 'New expense record has been created.' });
      } else {
        await updateExpense(editingExpense);
        toast({ title: 'Expense Updated', description: 'Expense details have been updated.' });
      }
      setEditingExpense(null);
      setIsAddingNew(false);
      fetchRecords();
      setSummaryRefresh((value) => value + 1);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to save expense. ' + error.message,
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = (expense) => {
    setDeleteConfirmation({
      isOpen: true,
      expenseId: expense.id,
      description: expense.description,
    });
  };

  const confirmDelete = async () => {
    if (deleteConfirmation.expenseId) {
      try {
        await deleteExpense(deleteConfirmation.expenseId);
        toast({
          title: 'Expense Deleted',
          description: 'The record has been removed.',
          variant: 'destructive',
        });
        fetchRecords();
        setSummaryRefresh((value) => value + 1);
      } catch (error) {
        toast({
          title: 'Error',
          description: 'Failed to delete expense: ' + error.message,
          variant: 'destructive',
        });
      }
    }
    setDeleteConfirmation({ isOpen: false, expenseId: null, description: '' });
  };

  const downloadCSV = async () => {
    try {
      let query = apiClient
        .from('expenses')
        .select('*')
        .order(sortField, { ascending: sortOrder === 'asc' });

      if (searchTerm) {
        query = query.ilike('q', searchTerm);
      }
      if (filterDateStart) {
        query = query.gte('date', filterDateStart);
      }
      if (filterDateEnd) {
        query = query.lte('date', filterDateEnd);
      }
      if (filterByCreator && filterByCreator !== 'all') {
        query = query.eq('created_by', filterByCreator);
      }

      const { data: rawExpenses, error } = await query;
      if (error) throw error;
      const exportList = rawExpenses || [];

      const headers = [
        'Date',
        'Description',
        'Amount',
        'Paid By',
        'Created By',
        'Added On',
        'Project Name',
        'Site Address',
        'Remarks',
      ];

      const rows = exportList.map((e) => [
        new Date(e.date).toLocaleDateString('en-IN'),
        `"${e.description?.replace(/"/g, '""') || ''}"`,
        e.amount,
        `"${e.paid_by?.replace(/"/g, '""') || ''}"`,
        `"${e.created_by_name || ''}"`,
        e.created_at ? new Date(e.created_at).toLocaleString('en-IN') : '',
        `"${e.project_name?.replace(/"/g, '""') || ''}"`,
        `"${e.site_address?.replace(/"/g, '""') || ''}"`,
        `"${e.remarks?.replace(/"/g, '""') || ''}"`,
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Expenses_Report_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast({
        title: 'Report Downloaded',
        description: `Exported ${exportList.length} records to CSV.`,
      });
    } catch (err) {
      toast({
        title: 'Error Exporting CSV',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  if (editingExpense) {
    return (
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 animate-in slide-in-from-right-4 duration-300">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <h2 className="text-xl font-bold text-gray-900">
            {isAddingNew ? 'Add New Expense' : 'Edit Expense'}
          </h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setEditingExpense(null)}
              disabled={isSaving}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              className="bg-primary hover:bg-primary-dark flex items-center text-white rounded-xl"
              disabled={isSaving}
            >
              <Save className="w-4 h-4 mr-2" />
              {isSaving ? 'Saving...' : 'Save Record'}
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-gray-700">Project Name</Label>
                <Textarea
                  rows={2}
                  value={editingExpense.projectName || ''}
                  onChange={(e) =>
                    setEditingExpense((prev) => ({ ...prev, projectName: e.target.value }))
                  }
                  placeholder="Which project is this for?"
                  className="rounded-xl resize-none"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-gray-700">Description</Label>
                <Textarea
                  rows={2}
                  value={editingExpense.description || ''}
                  onChange={(e) =>
                    setEditingExpense((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="What was the expense for?"
                  className="rounded-xl resize-none"
                />
              </div>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-gray-700">Site Address</Label>
                <Textarea
                  rows={2}
                  value={editingExpense.siteAddress || ''}
                  onChange={(e) =>
                    setEditingExpense((prev) => ({ ...prev, siteAddress: e.target.value }))
                  }
                  placeholder="Site address..."
                  className="rounded-xl resize-none"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-gray-700">Remarks</Label>
                <Textarea
                  rows={2}
                  value={editingExpense.remarks || ''}
                  onChange={(e) =>
                    setEditingExpense((prev) => ({ ...prev, remarks: e.target.value }))
                  }
                  placeholder="Additional details..."
                  className="rounded-xl resize-none"
                />
              </div>
            </div>
          </div>

          {/* Full-width bottom row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-700">Amount (₹)</Label>
              <Input
                type="number"
                value={editingExpense.amount || ''}
                onChange={(e) => setEditingExpense((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="0.00"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-700">Paid By</Label>
              <Input
                value={editingExpense.paidBy || ''}
                onChange={(e) => setEditingExpense((prev) => ({ ...prev, paidBy: e.target.value }))}
                placeholder="Who paid for this expense?"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-700">Date</Label>
              <AppDatePicker
                value={editingExpense.date || ''}
                max={new Date().toISOString().split('T')[0]}
                onChange={(e) => setEditingExpense((prev) => ({ ...prev, date: e.target.value }))}
                className="rounded-xl"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadingRecords && (!records || records.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p className="text-gray-500 font-medium text-sm">Loading expenses...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 w-full pb-12">
      {/* Standardized Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-xl font-black text-gray-900 tracking-tight flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-2xl">
              <IndianRupee className="w-6 h-6 text-primary" />
            </div>
            Expenses Management
          </h1>
          <p className="text-gray-500 font-medium mt-1 uppercase text-[10px] tracking-widest ml-1">
            Track and manage business expenditures
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              placeholder="Search Expenses..."
              className="pl-10 w-full h-10 text-sm bg-gray-50/50 border-gray-200 rounded-xl focus:ring-primary focus:border-primary transition-all shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={handleAddNew}
                className="bg-primary hover:bg-primary-dark text-white h-10 px-6 rounded-xl shadow-sm text-sm font-semibold shrink-0"
              >
                <Plus className="w-4 h-4 mr-2" /> Add Expense
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-gray-900 text-white border-gray-800">
              <p className="text-xs">Log a new business expense</p>
            </TooltipContent>
          </Tooltip>
        </div>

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
                  {(filterByCreator !== 'all' || filterDateStart || filterDateEnd) && (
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
                  disabled={totalRecords === 0}
                  className="h-10 px-4 rounded-xl border-gray-200 bg-gray-50/50 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-all text-sm font-bold uppercase tracking-widest leading-none"
                >
                  <Download className="w-4 h-4 mr-2" />
                  <span>Export CSV</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent className="bg-gray-900 text-white border-gray-800">
                <p className="text-xs">Download filtered expenses as CSV</p>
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
                  <SelectItem value="date">Date</SelectItem>
                  <SelectItem value="amount">Amount</SelectItem>
                  <SelectItem value="description">Description</SelectItem>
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
            Total Sum:{' '}
            <span className="text-primary">
              ₹{totalAmount.toLocaleString('en-IN')}
            </span>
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
                onClick={resetFilters}
                className="text-xs text-gray-400 hover:text-red-500"
              >
                <X className="w-3 h-3 mr-1" /> Reset All
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-500 uppercase">Quick Date</Label>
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
                <Label className="text-xs font-semibold text-gray-500 uppercase">From Date</Label>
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
                <Label className="text-xs font-semibold text-gray-500 uppercase">To Date</Label>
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
                <Label className="text-xs font-semibold text-gray-500 uppercase">Created By</Label>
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
            {endIndex} of {totalRecords}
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
                  Date
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px]">
                  Description / Remarks
                </th>
                <th className="text-right py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Amount
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap hidden md:table-cell">
                  Paid By
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap hidden md:table-cell">
                  Created By
                </th>
                <th className="text-left py-3 px-3 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap hidden lg:table-cell">
                  Added On
                </th>
                <th className="text-center py-3 px-2 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loadingRecords ? (
                <tr>
                  <td colSpan={7} className="py-20 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                      <p className="text-gray-500 font-medium text-sm">Loading expenses...</p>
                    </div>
                  </td>
                </tr>
              ) : records.length > 0 ? (
                records.map((expense) => (
                  <tr
                    key={expense.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors group"
                  >
                    <td className="py-4 px-3 text-left align-top whitespace-nowrap text-gray-600">
                      <span className="font-mono text-xs text-gray-700">
                        {new Date(expense.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </td>
                    <td className="py-4 px-3 align-top text-gray-600">
                      <div className="font-semibold text-gray-900 group-hover:text-primary transition-colors break-words">
                        {expense.description}
                      </div>
                      {expense.projectName && (
                        <div className="text-xs text-gray-500 mt-1 break-words whitespace-normal">
                          <span className="font-semibold text-gray-400 uppercase tracking-wider text-[9px] mr-1">
                            Project:
                          </span>
                          {expense.projectName}
                        </div>
                      )}
                      {expense.siteAddress && (
                        <div className="text-xs text-gray-500 mt-0.5 break-words whitespace-normal">
                          <span className="font-semibold text-gray-400 uppercase tracking-wider text-[9px] mr-1">
                            Site:
                          </span>
                          {expense.siteAddress}
                        </div>
                      )}
                      {expense.remarks && (
                        <div className="text-xs text-gray-400 mt-1 italic break-words whitespace-normal">
                          {expense.remarks}
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-3 text-right align-top whitespace-nowrap">
                      <span className="font-bold text-gray-900 tabular-nums">
                        <Rupee />
                        {Number(expense.amount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-left align-top text-gray-600 hidden md:table-cell">
                      {expense.paidBy ? (
                        <div className="text-xs font-medium text-gray-700 tracking-tight">
                          {expense.paidBy}
                        </div>
                      ) : (
                        <span className="text-gray-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-4 px-3 text-left align-top text-gray-600 hidden md:table-cell">
                      <div className="text-xs font-medium text-gray-700 tracking-tight">
                        {expense.createdBy || '-'}
                      </div>
                    </td>
                    <td className="py-4 px-3 text-left align-top text-gray-600 hidden lg:table-cell">
                      {expense.createdAt ? (
                        <div className="text-xs text-gray-600">
                          <div className="font-mono">
                            {new Date(expense.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                          <div className="text-gray-400 text-[10px]">
                            {new Date(expense.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-300 text-xs">—</span>
                      )}
                    </td>

                    <td className="py-4 px-2 text-center align-top whitespace-nowrap">
                      <div className="flex justify-center items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => handleEdit(expense)}
                            >
                              <Edit className="h-4 w-4 text-gray-500" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            Edit record
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => handleDeleteClick(expense)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            Delete record
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-gray-400">
                      <IndianRupee className="w-12 h-12 mb-4 opacity-20" />
                      <p className="font-medium text-lg">No expenses found</p>
                      <p className="text-sm">Try adjusting your search or filters.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Removed bottom pagination as it is now in the top settings panel */}

      <AlertDialog
        open={deleteConfirmation.isOpen}
        onOpenChange={(isOpen) =>
          !isOpen && setDeleteConfirmation({ isOpen: false, expenseId: null, description: '' })
        }
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center text-red-600">
              <AlertCircle className="w-5 h-5 mr-2" />
              Delete Expense?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-gray-900">{deleteConfirmation.description}</span>?
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl"
            >
              Delete Record
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ExpensesManager;
