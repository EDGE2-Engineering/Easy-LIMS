import React, { useState, useMemo } from 'react';
import ReactSelect from 'react-select';
import { BookOpen, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useISCodes } from '@/contexts/ISCodesContext';
import { themedReactSelectStyles } from '@/lib/reactSelectStyles';
import { normalizeIsCodeItem, formatIsCodeLabel } from '@/utils/isCodesCatalog';

export default function IsCodesUsedSection({ value = [], onChange }) {
  const { isCodes: catalogRows, loading } = useISCodes();
  const [editingIndex, setEditingIndex] = useState(null);
  const [editDraft, setEditDraft] = useState({ code: '', description: '' });
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState({ code: '', description: '' });

  const catalog = useMemo(
    () =>
      (Array.isArray(catalogRows) ? catalogRows : [])
        .map((item, idx) => normalizeIsCodeItem(item, idx))
        .filter(Boolean),
    [catalogRows]
  );

  const selectedList = useMemo(
    () =>
      (Array.isArray(value) ? value : [])
        .map((item, idx) => normalizeIsCodeItem(item, idx))
        .filter(Boolean),
    [value]
  );

  const selectedCodeSet = useMemo(
    () => new Set(selectedList.map((item) => item.code.toLowerCase())),
    [selectedList]
  );

  const dropdownOptions = useMemo(
    () =>
      catalog
        .filter((item) => !selectedCodeSet.has(item.code.toLowerCase()))
        .map((item) => ({
          value: item.id,
          label: formatIsCodeLabel(item),
          item,
        })),
    [catalog, selectedCodeSet]
  );

  const emitChange = (nextList) => {
    const normalized = nextList
      .map((item, idx) => normalizeIsCodeItem(item, idx))
      .filter(Boolean);
    onChange(normalized);
  };

  const handleSelectChange = (selectedOptions) => {
    if (!selectedOptions || selectedOptions.length === 0) return;
    const toAdd = selectedOptions
      .map((opt) => opt.item)
      .filter((item) => item && !selectedCodeSet.has(item.code.toLowerCase()));
    if (toAdd.length > 0) {
      emitChange([...selectedList, ...toAdd]);
    }
  };

  const handleRemove = (index) => {
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
    emitChange(selectedList.filter((_, i) => i !== index));
  };

  const handleStartEdit = (index) => {
    const target = selectedList[index];
    setEditingIndex(index);
    setEditDraft({
      code: target.code || '',
      description: target.description || '',
    });
  };

  const handleSaveEdit = (index) => {
    const code = editDraft.code.trim();
    const description = editDraft.description.trim();
    if (!code && !description) return;
    const updated = selectedList.map((item, i) =>
      i === index
        ? normalizeIsCodeItem({ ...item, code, description }, i)
        : item
    );
    emitChange(updated);
    setEditingIndex(null);
  };

  const handleAddCustom = () => {
    const code = customDraft.code.trim();
    const description = customDraft.description.trim();
    if (!code && !description) return;
    const newItem = normalizeIsCodeItem(
      {
        id: `is-custom-${Date.now()}`,
        code,
        description,
      },
      selectedList.length
    );
    emitChange([...selectedList, newItem]);
    setCustomDraft({ code: '', description: '' });
    setIsAddingCustom(false);
  };

  return (
    <div className="mb-4 rounded-xl border border-gray-200 dark:border-border bg-gray-50/40 dark:bg-card/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-primary shrink-0" />
          <h3 className="text-sm font-bold text-gray-800 dark:text-foreground">IS Codes Used</h3>
          {selectedList.length > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {selectedList.length} selected
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAddingCustom((prev) => !prev)}
            className="h-7 px-2.5 text-xs rounded-lg"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Custom
          </Button>
          {selectedList.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingIndex(null);
                emitChange([]);
              }}
              className="h-7 px-2 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
            >
              Clear All
            </Button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-gray-500 dark:text-muted-foreground italic">
        Search and select one or more IS codes from the catalog (managed under Settings → System →
        IS Codes). You can edit or remove items in the selected list below.
      </p>

      <div>
        <ReactSelect
          className="text-xs"
          classNamePrefix="react-select"
          isMulti
          isSearchable
          isClearable={false}
          closeMenuOnSelect={false}
          hideSelectedOptions
          controlShouldRenderValue={false}
          options={dropdownOptions}
          value={[]}
          onChange={handleSelectChange}
          isLoading={loading}
          placeholder={
            loading
              ? 'Loading IS codes...'
              : catalog.length === 0
                ? 'No IS codes in database — add them in Settings → System → IS Codes'
                : dropdownOptions.length > 0
                  ? 'Search IS Codes (e.g. IS 1498, IS 6403, IS 2720)...'
                  : 'All catalog IS codes have been added'
          }
          noOptionsMessage={({ inputValue }) =>
            inputValue
              ? `No matching IS code found for "${inputValue}"`
              : catalog.length === 0
                ? 'No IS codes configured yet (Settings → System → IS Codes)'
                : 'All catalog IS codes are already selected'
          }
          styles={themedReactSelectStyles({
            minHeight: '40px',
            borderRadius: '0.75rem',
            fontSize: '0.8rem',
          })}
        />
      </div>

      {isAddingCustom && (
        <div className="p-3 rounded-lg border border-primary/30 bg-white dark:bg-muted/20 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <Input
            className="h-8 text-xs sm:w-52"
            placeholder="IS Code (e.g. IS 2911)"
            value={customDraft.code}
            onChange={(e) => setCustomDraft((prev) => ({ ...prev, code: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
          />
          <Input
            className="h-8 text-xs flex-1"
            placeholder="Description (e.g. Code of practice for design and construction of pile foundations)"
            value={customDraft.description}
            onChange={(e) => setCustomDraft((prev) => ({ ...prev, description: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
          />
          <div className="flex items-center gap-1 justify-end shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={handleAddCustom}
              disabled={!customDraft.code.trim() && !customDraft.description.trim()}
              className="h-8 px-3 text-xs bg-primary hover:bg-primary-dark text-white"
            >
              <Check className="w-3.5 h-3.5 mr-1" /> Add
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setIsAddingCustom(false);
                setCustomDraft({ code: '', description: '' });
              }}
              className="h-8 w-8"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}

      {selectedList.length > 0 ? (
        <div className="rounded-lg border border-gray-200 dark:border-border bg-white dark:bg-card divide-y divide-gray-100 dark:divide-border overflow-hidden">
          {selectedList.map((item, idx) => {
            const isEditing = editingIndex === idx;
            return (
              <div
                key={`${item.id}-${idx}`}
                className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-gray-50/70 dark:hover:bg-muted/20 transition-colors"
              >
                {isEditing ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
                      <span className="text-[11px] font-bold text-gray-400 w-5 shrink-0">
                        {idx + 1}.
                      </span>
                      <Input
                        className="h-7 text-xs sm:w-48"
                        placeholder="IS Code"
                        value={editDraft.code}
                        onChange={(e) =>
                          setEditDraft((prev) => ({ ...prev, code: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit(idx);
                          } else if (e.key === 'Escape') {
                            setEditingIndex(null);
                          }
                        }}
                      />
                      <Input
                        className="h-7 text-xs flex-1"
                        placeholder="Description"
                        value={editDraft.description}
                        onChange={(e) =>
                          setEditDraft((prev) => ({ ...prev, description: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit(idx);
                          } else if (e.key === 'Escape') {
                            setEditingIndex(null);
                          }
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-1 justify-end shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleSaveEdit(idx)}
                        className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                        title="Save changes"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditingIndex(null)}
                        className="h-7 w-7 text-gray-500 hover:text-gray-700"
                        title="Cancel editing"
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start sm:items-center gap-2 flex-1 min-w-0">
                      <span className="text-[11px] font-bold text-gray-400 w-5 shrink-0 pt-0.5 sm:pt-0">
                        {idx + 1}.
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-foreground shrink-0">
                        {item.code}
                      </span>
                      {item.description && (
                        <span className="text-gray-600 dark:text-muted-foreground break-words">
                          — {item.description}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 justify-end shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleStartEdit(idx)}
                        className="h-7 w-7 text-gray-500 hover:text-primary"
                        title="Edit this IS code"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemove(idx)}
                        className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Remove this IS code"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-xs text-gray-400 dark:text-muted-foreground italic px-3 py-2.5 rounded-lg border border-dashed border-gray-200 dark:border-border text-center">
          No IS codes selected yet. Use the searchable dropdown above to add IS codes for this
          report.
        </div>
      )}
    </div>
  );
}
