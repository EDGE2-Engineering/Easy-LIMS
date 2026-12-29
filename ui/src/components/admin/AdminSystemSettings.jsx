import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MermaidDiagram } from '@lightenna/react-mermaid-diagram';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import {
  Ruler,
  Hash,
  CreditCard,
  FileText,
  Axe,
  Building2,
  Info,
  CheckCircle2,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  HandHeart,
  SwatchBook,
  TestTube,
  MapPin,
  BriefcaseBusiness,
  Package,
  UsersRound,
  Fullscreen,
  IndianRupee,
  Calendar,
  ShieldCheck,
  Mountain,
  Landmark,
  Truck,
  Scale,
  Mail,
  BookOpen,
} from 'lucide-react';

import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import AdminUnitTypesManager from './AdminUnitTypesManager';
import AdminHSNCodesManager from './AdminHSNCodesManager';
import AdminISCodesManager from './AdminISCodesManager';
import AdminSettingsManager from './AdminSettingsManager';
import AdminCompactionSettingsManager from './AdminCompactionSettingsManager';
import AdminTermsManager from './AdminTermsManager';
import AdminTechnicalsManager from './AdminTechnicalsManager';
import AdminPaymentTermsManager from './AdminPaymentTermsManager';
import AdminCollectionCentersManager from './AdminCollectionCentersManager';
import AdminMaterialsManager from './AdminMaterialsManager';
import AdminMaterialFormsManager from './AdminMaterialFormsManager';
import AdminUsersManager from './AdminUsersManager';
import AdminBearingCapacityManager from './AdminBearingCapacityManager';
import AdminBankStatementsManager from './AdminBankStatementsManager';
import AdminVendorsSuppliersManager from './AdminVendorsSuppliersManager';
import AdminEmailSettingsManager from './AdminEmailSettingsManager';

import { enableInfoDiagramZoom, getSiteContent, ROLES, SETTINGS_ITEM_IDS } from '../../data/config';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/contexts/AuthContext';

// Map of tab id → component (used for standalone rendering)
const TAB_COMPONENTS = {
  unit_types: <AdminUnitTypesManager />,
  hsn_codes: <AdminHSNCodesManager />,
  is_codes: <AdminISCodesManager />,
  terms: <AdminTermsManager />,
  technicals: <AdminTechnicalsManager />,
  payment_terms: <AdminPaymentTermsManager />,
  materials: <AdminMaterialsManager />,
  material_forms: <AdminMaterialFormsManager />,
  payment_settings: <AdminSettingsManager />,
  email: <AdminEmailSettingsManager />,
  compaction: <AdminCompactionSettingsManager />,
  collection_centers: <AdminCollectionCentersManager />,
  bearing_capacity: <AdminBearingCapacityManager />,
  vendors_suppliers: <AdminVendorsSuppliersManager />,
  users: <AdminUsersManager />,
  statements: <AdminBankStatementsManager />,
};

const AdminSystemSettings = ({ id }) => {
  const navigate = useNavigate();
  const siteName = getSiteContent().global?.siteName;
  const activeTab = id || 'unit_types';
  const { canShowSettingsItem } = usePermissions();
  const { user } = useAuth();

  // Only admin and superadmin roles can access the statements tab
  const canAccessStatements =
    user?.role === ROLES.ADMIN.slug || user?.role === ROLES.SUPER_ADMIN.slug;

  // Redirect non-authorised users who navigate directly to /settings/system/statements
  useEffect(() => {
    if (activeTab === 'statements' && !canAccessStatements) {
      navigate('/settings/system/unit_types', { replace: true });
    }
  }, [activeTab, canAccessStatements, navigate]);

  const handleTabChange = (value) => {
    navigate(`/settings/system/${value}`);
  };

  // Roles that don't have system settings access (e.g. analyst) get a
  // standalone view of just the requested tab — no tab bar shown.
  if (!canShowSettingsItem(SETTINGS_ITEM_IDS.SYSTEM)) {
    // Block statements tab for non-admin roles even in standalone mode
    if (activeTab === 'statements' && !canAccessStatements) {
      return (
        <div className="p-8 border border-dashed rounded-xl bg-muted text-center italic text-sm text-gray-400">
          You do not have permission to access this section.
        </div>
      );
    }
    const StandaloneComponent = TAB_COMPONENTS[activeTab];
    return (
      <div className="space-y-4">
        {StandaloneComponent ?? (
          <div className="p-8 border border-dashed rounded-xl bg-muted text-center italic text-sm text-gray-400">
            Component "{activeTab}" not found.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <div className="flex justify-center mb-6">
          <TabsList className="bg-white p-1 border border-gray-200 rounded-xl shadow-sm h-auto inline-flex flex-wrap justify-center">
            <TabsTrigger
              value="unit_types"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Ruler className="w-4 h-4" /> Units
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage measurement units (e.g., mm, kg, N/mm²)</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="hsn_codes"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Hash className="w-4 h-4" /> Codes
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage HSN and SAC codes for GST billing</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="is_codes"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4" /> IS Codes
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage Indian Standard (IS) codes for reports</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="terms"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4" /> T&C
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Standard terms and conditions for documents</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="technicals"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Axe className="w-4 h-4" /> Technicals
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage technical specifications and standards</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="payment_terms"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4" /> Payment Terms
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage payment terms and clauses</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="materials"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <SwatchBook className="w-4 h-4" /> Materials
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage system materials list</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="material_forms"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <TestTube className="w-4 h-4" /> Testing Input Forms
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Associate testing input forms with materials</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="payment_settings"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <IndianRupee className="w-4 h-4" /> Payment
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Bank details and payment settings</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="email"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4" /> Email
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">SMTP configuration for campaigns and client reports</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="compaction"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4" /> Compaction
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Soil compaction mould specifications & empty mould weights</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="collection_centers"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" /> Collection Centers
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage sample collection points and locations</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            {/* Bearing Capacity tab - uncomment when needed
            <TabsTrigger
              value="bearing_capacity"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Mountain className="w-4 h-4" /> Bearing Capacity
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">
                    Bearing capacity factors Nc, Nq and Nγ vs. friction angle φ
                  </p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>
            */}

            <TabsTrigger
              value="vendors_suppliers"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4" /> Vendors & Suppliers
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">Manage testing agencies, outsourcing teams & suppliers</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            <TabsTrigger
              value="users"
              className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <UsersRound className="w-4 h-4" /> Users
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                  <p className="text-xs">System users</p>
                </TooltipContent>
              </Tooltip>
            </TabsTrigger>

            {canAccessStatements && (
              <TabsTrigger
                value="statements"
                className="px-2 py-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-white transition-all flex items-center gap-2"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="hidden flex items-center gap-2">
                      <Landmark className="w-4 h-4" /> Statements
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-gray-900 text-white border-gray-800">
                    <p className="text-xs">Bank transaction statements</p>
                  </TooltipContent>
                </Tooltip>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent
          value="unit_types"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminUnitTypesManager />
        </TabsContent>

        <TabsContent
          value="hsn_codes"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminHSNCodesManager />
        </TabsContent>

        <TabsContent
          value="is_codes"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminISCodesManager />
        </TabsContent>

        <TabsContent
          value="payment_settings"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminSettingsManager />
        </TabsContent>

        <TabsContent
          value="email"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminEmailSettingsManager />
        </TabsContent>

        <TabsContent
          value="compaction"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminCompactionSettingsManager />
        </TabsContent>

        <TabsContent
          value="terms"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminTermsManager />
        </TabsContent>

        <TabsContent
          value="technicals"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminTechnicalsManager />
        </TabsContent>

        <TabsContent
          value="payment_terms"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminPaymentTermsManager />
        </TabsContent>

        <TabsContent
          value="materials"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminMaterialsManager />
        </TabsContent>

        <TabsContent
          value="material_forms"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminMaterialFormsManager />
        </TabsContent>

        <TabsContent
          value="collection_centers"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminCollectionCentersManager />
        </TabsContent>

        <TabsContent
          value="vendors_suppliers"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminVendorsSuppliersManager />
        </TabsContent>

        <TabsContent
          value="users"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminUsersManager />
        </TabsContent>

        <TabsContent
          value="bearing_capacity"
          className="hidden focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <AdminBearingCapacityManager />
        </TabsContent>

        {canAccessStatements && (
          <TabsContent
            value="statements"
            className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
          >
            <AdminBankStatementsManager />
          </TabsContent>
        )}

        <TabsContent
          value="info"
          className="focus-visible:outline-none animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3 mb-2">
                <Info className="w-6 h-6 text-primary" /> System Information & Help
              </h2>
              <p className="text-gray-500">
                Learn how to use the EDGE2 {siteName} & Inward Management System effectively.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2 border-b pb-2">
                  <div className="w-2 h-2 rounded-full bg-primary" />
                  Inward Management
                </h3>
                <div className="space-y-3">
                  {[
                    'Register new samples received from clients with auto-generated Job Order numbers.',
                    "Track sample status from 'Received' through 'Testing' to 'Completed'.",
                    'Manage multiple samples under a single inward entry for bulk processing.',
                    'Filter and search records by Job Order #, PO/WO #, or Client name.',
                  ].map((text, i) => (
                    <div key={i} className="flex gap-3 text-sm text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2 border-b pb-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  Billing & Document Generation
                </h3>
                <div className="space-y-3">
                  {[
                    'Generate Quotations, Tax Invoices, and Proforma Invoices with consistent numbering.',
                    'Automatic tax calculations (GST) based on selected services and HSN codes.',
                    'Store and manage Terms & Conditions for different types of clients.',
                    'Export documents to professional PDF formats for client distribution.',
                  ].map((text, i) => (
                    <div key={i} className="flex gap-3 text-sm text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-primary/5 p-6 rounded-xl border border-primary/10">
              <h3 className="text-sm font-bold text-primary uppercase tracking-widest mb-4">
                System Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-900">Searchable Lists</p>
                  <p className="text-xs text-gray-500">
                    Most management pages include real-time search and advanced filters.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-900">Tablet & Desktop Ready</p>
                  <p className="text-xs text-gray-500">
                    The entire system is optimized for tablet and desktop use.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-900">Data Integrity</p>
                  <p className="text-xs text-gray-500">
                    All changes represent real-time updates to the database.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6 pt-4 border-t border-gray-100">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2 mb-2">
                    <div className="w-2 h-2 rounded-full bg-purple-500" />
                    System Process Flow
                  </h3>
                  <p className="text-sm text-gray-500 italic">
                    Visual representation of the standard material testing and billing cycle.
                  </p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-inner overflow-hidden relative group">
                <TransformWrapper
                  initialScale={1}
                  initialPositionX={0}
                  initialPositionY={0}
                  centerOnInit={true}
                  minScale={0.5}
                  maxScale={3}
                  disabled={!enableInfoDiagramZoom}
                >
                  {({ zoomIn, zoomOut, resetTransform }) => (
                    <>
                      {enableInfoDiagramZoom && (
                        <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="secondary"
                            size="icon"
                            className="w-10 h-10 rounded-xl bg-background/80 dark:bg-card/80 backdrop-blur shadow-sm border border-border hover:bg-background dark:hover:bg-card"
                            onClick={() => zoomIn()}
                            title="Zoom In"
                          >
                            <ZoomIn className="w-5 h-5 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="w-10 h-10 rounded-xl bg-background/80 dark:bg-card/80 backdrop-blur shadow-sm border border-border hover:bg-background dark:hover:bg-card"
                            onClick={() => zoomOut()}
                            title="Zoom Out"
                          >
                            <ZoomOut className="w-5 h-5 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="w-10 h-10 rounded-xl bg-background/80 dark:bg-card/80 backdrop-blur shadow-sm border border-border hover:bg-background dark:hover:bg-card"
                            onClick={() => resetTransform()}
                            title="Reset View"
                          >
                            <RotateCcw className="w-5 h-5 text-muted-foreground" />
                          </Button>
                        </div>
                      )}
                      <div className="flex justify-center w-full">
                        <TransformComponent
                          wrapperProps={{
                            style: {
                              width: '100%',
                              height: '600px',
                              cursor: 'grab',
                            },
                          }}
                          contentProps={{
                            style: {
                              width: '100%',
                              display: 'flex',
                              justifyContent: 'center',
                            },
                          }}
                        >
                          <div className="p-2 w-full min-h-[1200px] min-w-[1200px]">
                            <MermaidDiagram>
                              {`
                                                                flowchart TD
                                                                    A["Receive PO/WO from Client (After Quotation Approval)"] --> B
                                                                    A --> C
                                                                
                                                                    B["Generate Unified Identification Number (UIN) / Job Order Number upon Receipt of PO/WO and Material"] --> D
                                                                    D --> |"Testing Process (4–5 Days)"| F
                                                                
                                                                    C["Documents Team Raises Proforma Invoice upon Receipt of PO/WO and Sends to Client"]
                                                                
                                                                    D["Material Receiving Officer (MRO) Labels Material with UIN and Prepares Job Card cum Result Sheet (Internal Hard Copy), then Forwards to Relevant Department (Chemical / Physical / Soil / NDT)"]
                                                                
                                                                    F["Respective Department Conducts Testing and Records Results in Job Card cum Result Sheet (Internal Hard Copy), then Returns to MRO/Typist"] --> G
                                                                
                                                                    G["MRO Generates Final Report with ULR Number and Report Number"] --> H
                                                                    H["Authorized Signatory Reviews and Signs the Report"] --> I
                                                                    I["Seal Report, Scan & Photocopy; Send Scanned Copy to Documents Team"] --> J
                                                                
                                                                    J["Documents Team Confirms Payment Receipt; Upon Confirmation, Release Final Report to Client"]
                                                            `}
                            </MermaidDiagram>
                          </div>
                        </TransformComponent>
                      </div>
                    </>
                  )}
                </TransformWrapper>
                {enableInfoDiagramZoom && (
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-900/50 backdrop-blur-sm text-white px-4 py-1.5 rounded-full text-[10px] font-medium tracking-wider uppercase pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                    Drag to Pan • use buttons to zoom
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminSystemSettings;
