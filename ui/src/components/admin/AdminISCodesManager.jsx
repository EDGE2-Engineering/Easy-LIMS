import React, { useState, useMemo } from 'react';
import { Plus, Edit, Trash2, Save, Search, AlertCircle, BookOpen } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useISCodes } from '@/contexts/ISCodesContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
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

const AdminISCodesManager = () => {
  const { isCodes, loading, addIsCode, updateIsCode, deleteIsCode } = useISCodes();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [editingCode, setEditingCode] = useState(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState({
    isOpen: false,
    id: null,
    code: '',
  });

  const filteredIsCodes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return isCodes;
    return isCodes.filter(
      (item) =>
        (item.code || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
    );
  }, [isCodes, searchTerm]);

  const handleEdit = (item) => {
    setEditingCode({ ...item, description: item.description || '' });
    setIsAddingNew(false);
  };

  const handleAddNew = () => {
    setEditingCode({ code: '', description: '' });
    setIsAddingNew(true);
  };

  const handleSave = async () => {
    const trimmedCode = (editingCode?.code || '').trim();
    const trimmedDesc = (editingCode?.description || '').trim();

    if (!trimmedCode) {
      toast({
        title: 'Validation Error',
        description: 'IS Code cannot be empty.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (isAddingNew) {
        await addIsCode({ code: trimmedCode, description: trimmedDesc });
        toast({
          title: 'IS Code Added',
          description: `"${trimmedCode}" has been added to the database.`,
        });
      } else {
        await updateIsCode(editingCode.id, { code: trimmedCode, description: trimmedDesc });
        toast({
          title: 'IS Code Updated',
          description: `"${trimmedCode}" has been updated.`,
        });
      }
      setEditingCode(null);
      setIsAddingNew(false);
    } catch (error) {
      console.error('Failed to save IS code:', error);
      toast({
        title: 'Error',
        description: error?.message || 'Failed to save IS code.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = (item) => {
    setDeleteConfirmation({
      isOpen: true,
      id: item.id,
      code: item.code,
    });
  };

  const confirmDelete = async () => {
    if (deleteConfirmation.id) {
      try {
        await deleteIsCode(deleteConfirmation.id);
        toast({
          title: 'IS Code Deleted',
          description: `"${deleteConfirmation.code}" has been removed.`,
          variant: 'destructive',
        });
      } catch (error) {
        console.error('Error deleting IS code:', error);
        toast({
          title: 'Error',
          description: error?.message || 'Failed to delete IS code.',
          variant: 'destructive',
        });
      }
    }
    setDeleteConfirmation({ isOpen: false, id: null, code: '' });
  };

  if (loading && isCodes.length === 0) {
    return <div className="p-8 text-center text-gray-500">Loading IS codes...</div>;
  }

  if (editingCode) {
    return (
      <div className="bg-white dark:bg-card p-6 rounded-lg shadow-sm border border-gray-100 dark:border-border animate-in slide-in-from-right-4 duration-300">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900 dark:text-foreground">
            {isAddingNew ? 'Add New IS Code' : 'Edit IS Code'}
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditingCode(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              className="bg-primary hover:bg-primary-dark text-white"
              disabled={isSaving}
            >
              <Save className="w-4 h-4 mr-2" />
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>

        <div className="space-y-4 max-w-2xl">
          <div className="space-y-2">
            <Label>IS Code</Label>
            <Input
              value={editingCode.code}
              onChange={(e) => setEditingCode({ ...editingCode, code: e.target.value })}
              placeholder="e.g. IS 6403:1981"
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              rows={3}
              value={editingCode.description}
              onChange={(e) => setEditingCode({ ...editingCode, description: e.target.value })}
              placeholder="e.g. COP for Determination of Bearing Capacity of foundation."
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 w-full pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-xl font-black text-gray-900 dark:text-foreground tracking-tight flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-2xl">
              <BookOpen className="w-6 h-6 text-primary" />
            </div>
            IS Codes
          </h1>
          <p className="text-gray-500 dark:text-muted-foreground font-medium mt-1 uppercase text-[10px] tracking-widest ml-1">
            Manage Indian Standard (IS) codes referenced in geotechnical reports
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-grow">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
          <Input
            placeholder="Search IS codes or descriptions..."
            className="pl-10 w-full h-10 text-sm bg-gray-50/50 dark:bg-muted/30 border-gray-200 dark:border-border rounded-xl focus:ring-primary focus:border-primary transition-all shadow-sm"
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
              <Plus className="w-4 h-4 mr-2" /> Add IS Code
            </Button>
          </TooltipTrigger>
          <TooltipContent className="bg-gray-900 text-white border-gray-800">
            <p className="text-xs">Add a new Indian Standard (IS) code</p>
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="bg-white dark:bg-card rounded-2xl border border-gray-100 dark:border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border">
              <tr>
                <th className="text-left py-3 px-4 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap w-56">
                  IS Code
                </th>
                <th className="text-left py-3 px-4 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap">
                  Description
                </th>
                <th className="text-right py-3 px-4 font-bold text-gray-400 uppercase tracking-widest text-[10px] whitespace-nowrap w-24">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredIsCodes.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-gray-100 dark:border-border hover:bg-gray-50 dark:hover:bg-muted/30 transition-colors"
                >
                  <td className="py-4 px-4 text-sm text-gray-800 dark:text-foreground font-bold align-middle whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="py-4 px-4 text-sm text-gray-600 dark:text-muted-foreground align-middle">
                    {item.description || '—'}
                  </td>
                  <td className="py-4 px-4 text-right align-middle text-gray-600">
                    <div className="flex justify-end gap-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}>
                            <Edit className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="bg-gray-900 text-white border-gray-800">
                          <p className="text-xs">Edit IS code</p>
                        </TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteClick(item)}
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="bg-gray-900 text-white border-gray-800">
                          <p className="text-xs">Permanently delete this IS code</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredIsCodes.length === 0 && (
                <tr>
                  <td colSpan="3" className="py-10 text-center text-gray-500">
                    {searchTerm
                      ? 'No IS codes match your search.'
                      : 'No IS codes in database yet. Click "Add IS Code" to create one.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog
        open={deleteConfirmation.isOpen}
        onOpenChange={(isOpen) =>
          !isOpen && setDeleteConfirmation({ ...deleteConfirmation, isOpen: false })
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center text-red-600">
              <AlertCircle className="w-5 h-5 mr-2" />
              Delete IS Code?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteConfirmation.code}</strong>? Existing
              saved reports will keep their stored IS codes, but this code will no longer appear in
              the dropdown for new selections.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminISCodesManager;
