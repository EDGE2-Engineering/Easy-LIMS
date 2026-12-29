"""
Centralized Backend Role-Based Access Control (RBAC) for Easy-LIMS.

This module is the single source of truth for:
  1. API endpoint authorization (enforced in HTTP middleware for every /api/* route).
  2. Fine-grained resource/field-level checks (app_settings keys, job status transitions,
     document ownership, user management, approvals, tickets).
  3. Resolved UI permission payloads returned by /api/auth/login and /api/auth/me so
     the frontend remains strictly declarative ("dumb UI") and never makes independent
     role-based security decisions.
"""

from __future__ import annotations

from typing import Dict, List, Optional, Set, Tuple

# ============================================================================
# Canonical Role Slugs (must match users.role in PostgreSQL)
# ============================================================================

ROLE_SUPER_ADMIN = "superadmin"
ROLE_ADMIN = "admin"
ROLE_ANALYST = "analyst"  # Display label: Test Engineer
ROLE_TECHNICIAN = "technician"  # Display label: Lab Technician
ROLE_MRO = "mro"  # Display label: Material Receiving Officer
ROLE_ACCOUNTS = "accounts"  # Display label: Accounts Officer
ROLE_HUMAN_RESOURCE = "human_resource"  # Display label: Human Resource Officer

ADMINS: Set[str] = {ROLE_SUPER_ADMIN, ROLE_ADMIN}
ALL_ROLES: Set[str] = {
    ROLE_SUPER_ADMIN,
    ROLE_ADMIN,
    ROLE_ANALYST,
    ROLE_TECHNICIAN,
    ROLE_MRO,
    ROLE_ACCOUNTS,
    ROLE_HUMAN_RESOURCE,
}

JOB_VIEW_ROLES: Set[str] = ADMINS | {ROLE_MRO, ROLE_ANALYST, ROLE_TECHNICIAN, ROLE_ACCOUNTS}
JOB_MANAGE_ROLES: Set[str] = ADMINS | {ROLE_MRO}
JOB_TESTING_ROLES: Set[str] = ADMINS | {ROLE_MRO, ROLE_ANALYST, ROLE_TECHNICIAN}
DOC_MANAGE_ROLES: Set[str] = ADMINS | {ROLE_ACCOUNTS, ROLE_MRO}
CLIENT_MANAGE_ROLES: Set[str] = ADMINS | {ROLE_MRO, ROLE_ACCOUNTS}
EXPENSE_ROLES: Set[str] = ADMINS | {ROLE_ACCOUNTS}
HR_ROLES: Set[str] = ADMINS | {ROLE_HUMAN_RESOURCE}


def normalize_role(role: Optional[str]) -> str:
    return (role or "").strip().lower()


def is_super_admin_role(role: Optional[str]) -> bool:
    return normalize_role(role) == ROLE_SUPER_ADMIN


def is_admin_role(role: Optional[str]) -> bool:
    return normalize_role(role) in ADMINS


# ============================================================================
# Workflow State Transition Matrix (Authoritative Backend Copy)
# ============================================================================

# Ordered list of workflow states (used for admin revert checks)
WORKFLOW_STATE_ORDER: List[str] = [
    "JOB_CREATED",
    "QUOTATION_SENT",
    "WORK_ORDER_RECEIVED",
    "MATERIAL_RECEIVED",
    "TECHNICIANS_ASSIGNED",
    "UNDER_TESTING",
    "TEST_DATA_UNDER_REVIEW",
    "DATA_VERIFIED",
    "REPORT_GENERATED",
    "REPORT_UNDER_REVIEW",
    "REPORT_SIGNED",
    "INVOICE_GENERATED",
    "AWAITING_PAYMENT",
    "PAYMENT_RECEIVED",
    "REPORT_RELEASED",
    "JOB_COMPLETE",
]

# Each state maps to a list of {id, targetState, roles}
WORKFLOW_ACTIONS_BY_STATE: Dict[str, List[Dict[str, object]]] = {
    "JOB_CREATED": [
        {
            "id": "SEND_QUOTATION",
            "targetState": "QUOTATION_SENT",
            "roles": {ROLE_ADMIN, ROLE_MRO},
        }
    ],
    "QUOTATION_SENT": [
        {
            "id": "RECEIVE_WORK_ORDER",
            "targetState": "WORK_ORDER_RECEIVED",
            "roles": {ROLE_ADMIN, ROLE_MRO},
        }
    ],
    "WORK_ORDER_RECEIVED": [
        {
            "id": "RECEIVE_MATERIAL",
            "targetState": "MATERIAL_RECEIVED",
            "roles": {ROLE_ADMIN, ROLE_MRO},
        }
    ],
    "MATERIAL_RECEIVED": [
        {
            "id": "ASSIGN_TECHNICIANS",
            "targetState": "TECHNICIANS_ASSIGNED",
            "roles": {ROLE_ADMIN, ROLE_MRO},
        }
    ],
    "TECHNICIANS_ASSIGNED": [
        {
            "id": "START_TESTING",
            "targetState": "UNDER_TESTING",
            "roles": {ROLE_TECHNICIAN, ROLE_ADMIN, ROLE_ANALYST},
        }
    ],
    "UNDER_TESTING": [
        {
            "id": "COMPLETE_TESTING_AND_SUBMIT_FOR_REVIEW",
            "targetState": "TEST_DATA_UNDER_REVIEW",
            "roles": {ROLE_TECHNICIAN, ROLE_ADMIN, ROLE_ANALYST},
        }
    ],
    "TEST_DATA_UNDER_REVIEW": [
        {
            "id": "APPROVE_TEST_RESULTS",
            "targetState": "DATA_VERIFIED",
            "roles": {ROLE_ADMIN, ROLE_ANALYST},
        },
        {
            "id": "REJECT_TEST_RESULTS",
            "targetState": "UNDER_TESTING",
            "roles": {ROLE_ADMIN, ROLE_ANALYST},
        },
    ],
    "DATA_VERIFIED": [
        {
            "id": "GENERATE_REPORT",
            "targetState": "REPORT_GENERATED",
            "roles": {ROLE_ADMIN, ROLE_ANALYST},
        }
    ],
    "REPORT_GENERATED": [
        {
            "id": "SUBMIT_REPORT_REVIEW",
            "targetState": "REPORT_UNDER_REVIEW",
            "roles": {ROLE_ADMIN},
        }
    ],
    "REPORT_UNDER_REVIEW": [
        {
            "id": "SIGN_REPORT",
            "targetState": "REPORT_SIGNED",
            "roles": {ROLE_ADMIN},
        }
    ],
    "REPORT_SIGNED": [
        {
            "id": "GENERATE_INVOICE",
            "targetState": "INVOICE_GENERATED",
            "roles": {ROLE_ACCOUNTS},
        }
    ],
    "INVOICE_GENERATED": [
        {
            "id": "SEND_TO_CLIENT",
            "targetState": "AWAITING_PAYMENT",
            "roles": {ROLE_ACCOUNTS},
        }
    ],
    "AWAITING_PAYMENT": [
        {
            "id": "CONFIRM_PAYMENT",
            "targetState": "PAYMENT_RECEIVED",
            "roles": {ROLE_ACCOUNTS},
        }
    ],
    "PAYMENT_RECEIVED": [
        {
            "id": "RELEASE_REPORT",
            "targetState": "REPORT_RELEASED",
            "roles": {ROLE_ACCOUNTS},
        }
    ],
    "REPORT_RELEASED": [
        {
            "id": "MARK_JOB_COMPLETE",
            "targetState": "JOB_COMPLETE",
            "roles": {ROLE_ADMIN},
        }
    ],
    "JOB_COMPLETE": [],
}


def can_transition_job_status(role: str, from_state: Optional[str], to_state: str) -> bool:
    """Validate whether a role is authorized to transition a job from `from_state` to `to_state`."""
    r = normalize_role(role)
    if r in ADMINS:
        return True
    if not to_state or from_state == to_state:
        return True
    # Allow MRO to set initial quotation state when creating a quotation linked to a job
    if r == ROLE_MRO and to_state == "QUOTATION_SENT":
        return True
    # Allow Accounts to set invoice generated when creating a Tax Invoice linked to a job
    if r == ROLE_ACCOUNTS and to_state == "INVOICE_GENERATED":
        return True
    actions = WORKFLOW_ACTIONS_BY_STATE.get(from_state or "", [])
    for action in actions:
        if action["targetState"] == to_state and r in action["roles"]:
            return True
    return False


# ============================================================================
# UI Permission Matrix (Sent to Frontend via /api/auth/login & /api/auth/me)
# ============================================================================

ALL_ADMIN_VIEWS: List[str] = [
    "Dashboard",
    "Jobs",
    "Testing",
    "Documents",
    "Expenses",
    "Leaves",
    "Utilities",
    "Settings",
    "Approvals",
    "Client Pricing",
    "Organization",
    "Email",
    "Technician Dashboard",
    "MRO Dashboard",
    "HR Dashboard",
    "Inquiries",
    "My Leaves",
    "Tickets",
]

ALL_ADMIN_SETTINGS_ITEMS: List[str] = [
    "organization",
    "email",
    "clients",
    "client_pricing",
    "field_tests",
    "lab_tests",
    "packages",
    "sampling",
    "utilities",
    "system",
]

ALL_ADMIN_SETTINGS_SUB_VIEWS: List[str] = [
    "settings",
    "system",
    "users",
    "clients",
    "client_pricing",
    "field_tests",
    "lab_tests",
    "packages",
    "sampling",
    "utilities",
    "organization",
    "email",
]

ALL_ADMIN_SYSTEM_TABS: List[str] = [
    "unit_types",
    "hsn_codes",
    "is_codes",
    "terms",
    "technicals",
    "payment_terms",
    "materials",
    "material_forms",
    "payment_settings",
    "email",
    "compaction",
    "collection_centers",
    "bearing_capacity",
    "vendors_suppliers",
    "users",
    "statements",
    "info",
]

ALL_ADMIN_ORGANIZATION_TABS: List[str] = [
    "expenses",
    "insights",
    "leaves",
    "approvals",
    "audit_logs",
    "company_calendar",
]

ROLE_UI_PERMISSIONS: Dict[str, Dict[str, object]] = {
    ROLE_SUPER_ADMIN: {
        "default_route": "/dashboard",
        "views": ALL_ADMIN_VIEWS,
        "nav_items": ["dashboard", "jobs", "documents"],
        "navbar_actions": [],
        "settings_items": ALL_ADMIN_SETTINGS_ITEMS,
        "allowed_settings_sub_views": ALL_ADMIN_SETTINGS_SUB_VIEWS,
        "allowed_system_tabs": ALL_ADMIN_SYSTEM_TABS,
        "allowed_organization_tabs": ALL_ADMIN_ORGANIZATION_TABS,
    },
    ROLE_ADMIN: {
        "default_route": "/dashboard",
        "views": ALL_ADMIN_VIEWS,
        "nav_items": ["dashboard", "jobs", "documents"],
        "navbar_actions": [],
        "settings_items": ALL_ADMIN_SETTINGS_ITEMS,
        "allowed_settings_sub_views": ALL_ADMIN_SETTINGS_SUB_VIEWS,
        "allowed_system_tabs": ALL_ADMIN_SYSTEM_TABS,
        "allowed_organization_tabs": ALL_ADMIN_ORGANIZATION_TABS,
    },
    ROLE_ANALYST: {
        "default_route": "/analyst_dashboard",
        "views": ["Analyst Dashboard", "Jobs", "My Leaves", "Tickets"],
        "nav_items": ["analyst_dashboard", "jobs"],
        "navbar_actions": ["APPLY_LEAVE"],
        "settings_items": [],
        "allowed_settings_sub_views": [],
        "allowed_system_tabs": [],
        "allowed_organization_tabs": [],
    },
    ROLE_TECHNICIAN: {
        "default_route": "/technician_dashboard",
        "views": ["Technician Dashboard", "Jobs", "Testing", "My Leaves", "Tickets"],
        "nav_items": ["technician_dashboard", "jobs"],
        "navbar_actions": ["APPLY_LEAVE"],
        "settings_items": [],
        "allowed_settings_sub_views": [],
        "allowed_system_tabs": [],
        "allowed_organization_tabs": [],
    },
    ROLE_MRO: {
        "default_route": "/mro_dashboard",
        "views": ["MRO Dashboard", "Jobs", "Settings", "My Leaves", "Tickets"],
        "nav_items": ["mro_dashboard", "jobs", "clients"],
        "navbar_actions": ["APPLY_LEAVE"],
        "settings_items": [],
        # MRO ONLY has access to /settings/clients — NOT system, users, tests, etc.
        "allowed_settings_sub_views": ["clients"],
        "allowed_system_tabs": [],
        "allowed_organization_tabs": [],
    },
    ROLE_ACCOUNTS: {
        "default_route": "/accounts_dashboard",
        "views": ["Accounts Dashboard", "Documents", "Expenses", "Settings", "My Leaves", "Tickets"],
        "nav_items": ["accounts_dashboard", "documents", "expenses", "clients"],
        "navbar_actions": ["APPLY_LEAVE"],
        "settings_items": [],
        # Accounts ONLY has access to /settings/clients — NOT system, users, tests, etc.
        "allowed_settings_sub_views": ["clients"],
        "allowed_system_tabs": [],
        "allowed_organization_tabs": [],
    },
    ROLE_HUMAN_RESOURCE: {
        "default_route": "/hr_dashboard",
        "views": ["HR Dashboard", "Leaves", "Approvals", "Organization", "My Leaves", "Tickets"],
        "nav_items": ["hr_dashboard"],
        "navbar_actions": ["APPLY_LEAVE"],
        "settings_items": ["organization"],
        "allowed_settings_sub_views": ["organization"],
        "allowed_system_tabs": [],
        "allowed_organization_tabs": ["leaves", "approvals"],
    },
}


def get_user_permissions(role: Optional[str]) -> Dict[str, object]:
    """Build the authoritative permission contract for a user's role."""
    r = normalize_role(role)
    cfg = ROLE_UI_PERMISSIONS.get(r)
    if not cfg:
        return {
            "role": r,
            "is_super_admin": False,
            "is_admin": False,
            "is_standard": False,
            "default_route": "/",
            "views": [],
            "nav_items": [],
            "navbar_actions": [],
            "settings_items": [],
            "allowed_settings_sub_views": [],
            "allowed_system_tabs": [],
            "allowed_organization_tabs": [],
            "workflow_actions": {},
            "capabilities": {
                "can_revert_workflow": False,
                "can_delete_jobs": False,
                "can_modify_jobs": False,
                "can_delete_documents": False,
                "can_edit_others_documents": False,
                "can_access_documents_editor": False,
                "can_view_all_jobs": False,
                "can_access_all_test_types": False,
                "can_manage_tickets": False,
                "can_delete_tickets": False,
                "can_access_bank_statements": False,
                "can_manage_users": False,
                "can_view_test_details": False,
            },
        }

    is_admin = r in ADMINS
    is_super = r == ROLE_SUPER_ADMIN

    # Compute allowed workflow action IDs per state
    workflow_actions: Dict[str, List[str]] = {}
    for state, actions in WORKFLOW_ACTIONS_BY_STATE.items():
        allowed_ids = [
            str(a["id"])
            for a in actions
            if is_admin or r in a["roles"]
        ]
        workflow_actions[state] = allowed_ids

    return {
        "role": r,
        "is_super_admin": is_super,
        "is_admin": is_admin,
        "is_standard": r == ROLE_TECHNICIAN,
        "default_route": cfg["default_route"],
        "views": list(cfg["views"]),
        "nav_items": list(cfg["nav_items"]),
        "navbar_actions": list(cfg["navbar_actions"]),
        "settings_items": list(cfg["settings_items"]),
        "allowed_settings_sub_views": list(cfg["allowed_settings_sub_views"]),
        "allowed_system_tabs": list(cfg["allowed_system_tabs"]),
        "allowed_organization_tabs": list(cfg["allowed_organization_tabs"]),
        "workflow_actions": workflow_actions,
        "capabilities": {
            "can_revert_workflow": is_admin,
            "can_delete_jobs": is_admin,
            "can_modify_jobs": is_admin or r == ROLE_MRO,
            "can_delete_documents": is_admin,
            "can_edit_others_documents": is_admin,
            "can_access_documents_editor": r in DOC_MANAGE_ROLES,
            "can_view_all_jobs": is_admin or r in {ROLE_MRO, ROLE_ACCOUNTS},
            "can_access_all_test_types": is_admin or r == ROLE_ANALYST,
            "can_manage_tickets": is_admin,
            "can_delete_tickets": is_super,
            "can_access_bank_statements": is_admin,
            "can_manage_users": is_admin,
            "can_view_test_details": r != ROLE_TECHNICIAN,
        },
    }


# ============================================================================
# Fine-grained Resource / Field Policies
# ============================================================================

SENSITIVE_APP_SETTING_PREFIXES: Tuple[str, ...] = ("smtp_",)
ADMIN_ONLY_READ_SETTING_PREFIXES: Tuple[str, ...] = ("smtp_",)

ANALYST_WRITABLE_SETTING_KEYS: Set[str] = {
    "bearing_capacity_factors_data",
    "overburden_correction_data",
}
ANALYST_WRITABLE_SETTING_PREFIXES: Tuple[str, ...] = (
    "unit_weight_bulk_",
    "compaction_",
)
TECHNICIAN_WRITABLE_SETTING_PREFIXES: Tuple[str, ...] = (
    "compaction_",
)


def can_read_app_setting_key(role: Optional[str], setting_key: str) -> bool:
    """Admins can read all settings; non-admins never receive SMTP secrets."""
    if is_admin_role(role):
        return True
    key = (setting_key or "").strip().lower()
    if any(key.startswith(p) for p in ADMIN_ONLY_READ_SETTING_PREFIXES):
        return False
    return True


def can_write_app_setting_key(role: Optional[str], setting_key: str) -> bool:
    """Strictly restrict which app_settings keys non-admin roles may modify."""
    r = normalize_role(role)
    if r in ADMINS:
        return True
    key = (setting_key or "").strip()
    if r == ROLE_ANALYST:
        return key in ANALYST_WRITABLE_SETTING_KEYS or any(
            key.startswith(p) for p in ANALYST_WRITABLE_SETTING_PREFIXES
        )
    if r == ROLE_TECHNICIAN:
        return any(key.startswith(p) for p in TECHNICIAN_WRITABLE_SETTING_PREFIXES)
    return False


NON_ADMIN_TICKET_STATUSES: Set[str] = {
    "Open",
    "Need More Details",
    "Needs Verification",
    "Verified",
    "Resolved",
    "Invalid Requirement",
}


def sanitize_user_record(record: dict, viewer_role: Optional[str]) -> dict:
    """Strip sensitive columns from user records based on viewer role."""
    r = normalize_role(viewer_role)
    cleaned = dict(record)
    if r not in ADMINS:
        cleaned.pop("password", None)
    if r not in HR_ROLES:
        cleaned.pop("base_salary", None)
    return cleaned


# ============================================================================
# Strict Central API Route Authorization Policy (Default-Deny)
# ============================================================================

# Ordered list of (path_prefix, {METHOD: allowed_roles_set}).
# First matching prefix wins, so more specific prefixes MUST come before shorter ones.
ROUTE_POLICIES: List[Tuple[str, Dict[str, Set[str]]]] = [
    # --- Auth ---
    ("/api/auth/logout", {"POST": ALL_ROLES}),
    ("/api/auth/me", {"GET": ALL_ROLES}),

    # --- Safe Lookup / Filter Options ---
    ("/api/filter-options/users", {"GET": ALL_ROLES}),
    ("/api/filter-options/clients", {"GET": ALL_ROLES}),

    # --- User Management (strictly Admin for writes; Admin + HR for roster reads) ---
    ("/api/users", {
        "GET": HR_ROLES,
        "POST": ADMINS,
        "PUT": ADMINS,
        "PATCH": ADMINS,
        "DELETE": ADMINS,
    }),

    # --- App Settings (fine-grained key filtering/whitelisting also in handler) ---
    ("/api/app-settings", {
        "GET": ALL_ROLES,
        "POST": ADMINS | {ROLE_ANALYST, ROLE_TECHNICIAN},
        "PUT": ADMINS | {ROLE_ANALYST, ROLE_TECHNICIAN},
        "DELETE": ADMINS,
    }),

    # --- Banking & Business Insights ---
    ("/api/bank-statements", {
        "GET": ADMINS,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),
    ("/api/bank-accounts", {
        "GET": DOC_MANAGE_ROLES,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),
    ("/api/insights", {
        "GET": ADMINS,
    }),

    # --- Expenses ---
    ("/api/expenses", {
        "GET": EXPENSE_ROLES,
        "POST": EXPENSE_ROLES,
        "PUT": EXPENSE_ROLES,
        "DELETE": EXPENSE_ROLES,
    }),

    # --- Email (Admin-only configuration, templates, campaigns, dispatch) ---
    ("/api/email/send-report", {
        "POST": ADMINS | {ROLE_ACCOUNTS},
    }),
    ("/api/email", {
        "GET": ADMINS,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),
    ("/api/email-logs", {
        "GET": ADMINS,
        "POST": ADMINS,
    }),
    ("/api/email-templates", {
        "GET": ADMINS,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),

    # --- System Master Catalogs (Read for operational roles; Write strictly Admin-only) ---
    ("/api/service-units", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/hsn-sac-codes", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/is-codes", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/materials", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/material-form-associations", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/payment-terms", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/terms-conditions", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/technicals", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/collection-centers", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/vendors-suppliers", {
        "GET": ADMINS | {ROLE_ACCOUNTS, ROLE_MRO, ROLE_ANALYST},
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),

    # --- Test & Sampling Catalogs + Client Pricing ---
    ("/api/field-tests", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/field-test-to-", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/lab-tests", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/lab-test-to-", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/sampling", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/sampling-to-", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/packages", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),
    ("/api/client-pricing", {"GET": ALL_ROLES, "POST": ADMINS, "PUT": ADMINS, "DELETE": ADMINS}),

    # --- Clients ---
    ("/api/clients", {
        "GET": JOB_VIEW_ROLES,
        "POST": CLIENT_MANAGE_ROLES,
        "PUT": CLIENT_MANAGE_ROLES,
        "DELETE": CLIENT_MANAGE_ROLES,
    }),

    # --- Documents (Quotations / Invoices) ---
    ("/api/documents", {
        "GET": JOB_VIEW_ROLES,
        "POST": DOC_MANAGE_ROLES,
        "PUT": DOC_MANAGE_ROLES,
        "DELETE": ADMINS,
    }),

    # --- Jobs, Workflow, Technicians, Material Inward, Job Tests, Reports ---
    ("/api/job-technicians", {
        "GET": JOB_VIEW_ROLES,
        "POST": JOB_MANAGE_ROLES,
        "DELETE": JOB_MANAGE_ROLES,
    }),
    ("/api/job-workflow-logs", {
        "GET": JOB_VIEW_ROLES,
        "POST": JOB_VIEW_ROLES,
    }),
    ("/api/workflow-logs", {
        "GET": JOB_VIEW_ROLES,
    }),
    ("/api/job-tests", {
        "GET": JOB_TESTING_ROLES,
        "POST": JOB_TESTING_ROLES,
        "PUT": JOB_TESTING_ROLES,
        "DELETE": JOB_TESTING_ROLES,
    }),
    ("/api/technician-capabilities", {
        "GET": JOB_TESTING_ROLES,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),
    ("/api/material-samples", {
        "GET": JOB_TESTING_ROLES,
        "POST": JOB_TESTING_ROLES,
        "PUT": JOB_TESTING_ROLES,
        "DELETE": JOB_MANAGE_ROLES,
    }),
    ("/api/material-inward", {
        "GET": JOB_TESTING_ROLES,
        "POST": JOB_MANAGE_ROLES,
        "PUT": JOB_MANAGE_ROLES,
        "DELETE": JOB_MANAGE_ROLES,
    }),
    ("/api/jobs", {
        "GET": JOB_VIEW_ROLES,
        "POST": JOB_MANAGE_ROLES,
        "PUT": JOB_VIEW_ROLES,  # Field & workflow-transition restrictions enforced in handler
        "DELETE": ADMINS,
    }),
    ("/api/reports", {
        "GET": JOB_VIEW_ROLES,
        "POST": JOB_TESTING_ROLES,
        "PUT": JOB_TESTING_ROLES,
        "DELETE": ADMINS,
    }),

    # --- HR, Approvals, Leaves, Company Calendar ---
    ("/api/approvals", {
        "GET": ALL_ROLES,  # Non-HR/non-admin filtered to own requests in handler
        "POST": ALL_ROLES,  # Non-HR/non-admin forced to requester_id = self, status = PENDING
        "PUT": HR_ROLES,
        "DELETE": ALL_ROLES,  # Non-HR/non-admin restricted to own PENDING request in handler
    }),
    ("/api/leaves", {
        "GET": ALL_ROLES,  # Non-HR/non-admin filtered to own requests in handler
    }),
    ("/api/calendar", {
        "GET": ALL_ROLES,
        "POST": ADMINS,
        "PUT": ADMINS,
        "DELETE": ADMINS,
    }),

    # --- Audit Logs ---
    ("/api/audit-logs", {
        "GET": ADMINS,
        "POST": ALL_ROLES,
    }),

    # --- Inquiries ---
    ("/api/inquiries", {
        "GET": JOB_MANAGE_ROLES,
        "POST": JOB_MANAGE_ROLES,
        "PUT": JOB_MANAGE_ROLES,
        "DELETE": JOB_MANAGE_ROLES,
    }),

    # --- Support Tickets ---
    ("/api/ticket-comments", {
        "GET": ALL_ROLES,
        "POST": ALL_ROLES,
        "PUT": ALL_ROLES,
        "DELETE": ALL_ROLES,  # Ownership/admin checked in handler
    }),
    ("/api/ticket-history", {
        "GET": ALL_ROLES,
        "POST": ALL_ROLES,
    }),
    ("/api/tickets", {
        "GET": ALL_ROLES,
        "POST": ALL_ROLES,
        "PUT": ALL_ROLES,  # Ownership & allowed statuses checked in handler
        "DELETE": {ROLE_SUPER_ADMIN},
    }),

    # --- Files ---
    ("/api/files", {
        "GET": ALL_ROLES,
        "POST": ALL_ROLES,
        "DELETE": ADMINS,
    }),
]


def _matches_prefix(path: str, prefix: str) -> bool:
    if prefix.endswith("-"):
        return path.startswith(prefix)
    return path == prefix or path.startswith(prefix + "/")


def authorize_api_request(role: Optional[str], method: str, path: str) -> Tuple[bool, str]:
    """
    Strictly authorize an API request by (role, HTTP method, path).
    Returns (allowed, reason). Default-deny for any unrecognized route or method.
    """
    r = normalize_role(role)
    m = (method or "").upper()

    if m == "OPTIONS":
        return True, ""

    if r not in ALL_ROLES:
        return False, f"Unrecognized user role '{r}'"

    for prefix, method_map in ROUTE_POLICIES:
        if _matches_prefix(path, prefix):
            allowed_roles = method_map.get(m)
            if allowed_roles is None:
                return False, f"Method {m} is not allowed on {path}"
            if r in allowed_roles:
                return True, ""
            return False, "Access denied: your role does not have permission for this action"

    # Default-deny any unrecognized /api/* endpoint for non-admins
    if r in ADMINS:
        return True, ""
    return False, "Access denied: endpoint is restricted"
