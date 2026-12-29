import { createHashRouter, RouterProvider, Navigate } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from '@/contexts/AuthContext';
import { Toaster } from '@/components/ui/toaster';
import { FieldTestsProvider } from '@/contexts/FieldTestsContext';
import { LabTestsProvider } from '@/contexts/LabTestsContext';
import { ClientsProvider } from '@/contexts/ClientsContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { UnitTypesProvider } from '@/contexts/UnitTypesContext';
import { HSNCodesProvider } from '@/contexts/HSNCodesContext';
import { ISCodesProvider } from '@/contexts/ISCodesContext';
import { TermsAndConditionsProvider } from '@/contexts/TermsAndConditionsContext';
import { TechnicalsProvider } from '@/contexts/TechnicalsContext';
import { PaymentTermsProvider } from '@/contexts/PaymentTermsContext';
import { MaterialsProvider } from '@/contexts/MaterialsContext';
import { SamplingProvider } from '@/contexts/SamplingContext';
import { PackagesProvider } from '@/contexts/PackagesContext';
import { ExpensesProvider } from '@/contexts/ExpensesContext';
import { WorkflowProvider } from '@/contexts/WorkflowContext';
import { BankAccountsProvider } from '@/contexts/BankAccountsContext';
import { BankStatementsProvider } from '@/contexts/BankStatementsContext';
import { VendorsSuppliersProvider } from '@/contexts/VendorsSuppliersContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { getSiteContent } from '@/data/config';
import { TooltipProvider } from '@/components/ui/tooltip';

import FieldTestDetailPage from '@/pages/FieldTestDetailPage.jsx';
import LabTestDetailPage from '@/pages/LabTestDetailPage.jsx';
import AdminPage from '@/pages/AdminPage';
import NewQuotationPage from '@/pages/NewQuotationPage.jsx';
import DeviceRestriction from '@/components/DeviceRestriction';
import UpdateDetector from '@/components/UpdateDetector';

const router = createHashRouter(
  [
    {
      path: '/',
      element: <Navigate to="/dashboard" replace />,
    },
    {
      path: '/dashboard',
      element: <AdminPage defaultTab="dashboard" />,
    },
    {
      path: '/analyst_dashboard',
      element: <AdminPage defaultTab="analyst_dashboard" />,
    },
    {
      path: '/accounts_dashboard',
      element: <AdminPage defaultTab="accounts_dashboard" />,
    },
    {
      path: '/technician_dashboard',
      element: <AdminPage defaultTab="technician_dashboard" />,
    },
    {
      path: '/mro_dashboard',
      element: <AdminPage defaultTab="mro_dashboard" />,
    },
    {
      path: '/hr_dashboard',
      element: <AdminPage defaultTab="hr_dashboard" />,
    },
    {
      path: '/jobs/:id?',
      element: <AdminPage defaultTab="jobs" />,
    },
    {
      path: '/documents/:id?',
      element: <AdminPage defaultTab="documents" />,
    },
    {
      path: '/expenses/:id?',
      element: <AdminPage defaultTab="expenses" />,
    },
    {
      path: '/testing/:id?',
      element: <AdminPage defaultTab="testing" />,
    },
    {
      path: '/work_log/:id?',
      element: <AdminPage defaultTab="work_log" />,
    },
    {
      path: '/approvals/:id?',
      element: <AdminPage defaultTab="approvals" />,
    },
    {
      path: '/my_leaves',
      element: <AdminPage defaultTab="my_leaves" />,
    },
    {
      path: '/tickets/:id?',
      element: <AdminPage defaultTab="tickets" />,
    },
    {
      path: '/settings/:tab?/:id?',
      element: <AdminPage isSettingsRoute />,
    },
    {
      path: '/doc',
      element: (
        <ProtectedRoute capability="can_access_documents_editor">
          <NewQuotationPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/doc/',
      element: (
        <ProtectedRoute capability="can_access_documents_editor">
          <NewQuotationPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/doc/:id',
      element: (
        <ProtectedRoute capability="can_access_documents_editor">
          <NewQuotationPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/doc/new',
      element: (
        <ProtectedRoute capability="can_access_documents_editor">
          <NewQuotationPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/field-test/:id',
      element: (
        <ProtectedRoute capability="can_view_test_details">
          <FieldTestDetailPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/lab-test/:id',
      element: (
        <ProtectedRoute capability="can_view_test_details">
          <LabTestDetailPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/admin',
      element: <Navigate to="/" replace />,
    },
  ],
  {
    future: {
      v7_startTransition: true,
      v7_relativeSplatPath: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
      v7_fetcherPersist: true,
    },
  }
);

function App() {
  return (
    <HelmetProvider>
      <DeviceRestriction>
        <AuthProvider>
          <ThemeProvider>
            <FieldTestsProvider>
              <WorkflowProvider>
                <SamplingProvider>
                  <LabTestsProvider>
                    <PackagesProvider>
                      <ClientsProvider>
                        <SettingsProvider>
                          <UnitTypesProvider>
                            <HSNCodesProvider>
                              <ISCodesProvider>
                                <MaterialsProvider>
                                <TermsAndConditionsProvider>
                                  <TechnicalsProvider>
                                    <PaymentTermsProvider>
                                      <ExpensesProvider>
                                        <BankAccountsProvider>
                                          <BankStatementsProvider>
                                            <VendorsSuppliersProvider>
                                              <Helmet>
                                                <title>{getSiteContent().global?.siteName}</title>
                                                <link
                                                  rel="preconnect"
                                                  href="https://fonts.googleapis.com"
                                                />
                                                <link
                                                  rel="preconnect"
                                                  href="https://fonts.gstatic.com"
                                                  crossOrigin="anonymous"
                                                />
                                                <link
                                                  href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap"
                                                  rel="stylesheet"
                                                />
                                              </Helmet>
                                              <div className="min-h-screen bg-background text-foreground">
                                                <TooltipProvider>
                                                  <RouterProvider
                                                    router={router}
                                                    future={{
                                                      v7_startTransition: true,
                                                      v7_relativeSplatPath: true,
                                                    }}
                                                  />
                                                </TooltipProvider>
                                                <Toaster />
                                                <UpdateDetector />
                                              </div>
                                            </VendorsSuppliersProvider>
                                          </BankStatementsProvider>
                                        </BankAccountsProvider>
                                      </ExpensesProvider>
                                    </PaymentTermsProvider>
                                  </TechnicalsProvider>
                                </TermsAndConditionsProvider>
                                </MaterialsProvider>
                              </ISCodesProvider>
                            </HSNCodesProvider>
                          </UnitTypesProvider>
                        </SettingsProvider>
                      </ClientsProvider>
                    </PackagesProvider>
                  </LabTestsProvider>
                </SamplingProvider>
              </WorkflowProvider>
            </FieldTestsProvider>
          </ThemeProvider>
        </AuthProvider>
      </DeviceRestriction>
    </HelmetProvider>
  );
}

export default App;
