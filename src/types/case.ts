export type CaseStatus = 'Under Investigation' | 'Cleared' | 'Solved' | 'Amicably Settled';
export type CaseStage = 'Consummated' | 'Frustrated' | 'Attempted';
export type CrimeClassification = 'Index Crime' | 'Non-Index Crime' | 'Vehicular Incident';
export type CasePriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type SuspectStatus = 'Arrested / Inquested' | 'At Large' | 'Detained at CCPS' | 'Referred to Prosecutor' | 'Released' | 'Unknown';

export const RECKLESS_IMPRUDENCE_CRIMES = [
  'Reckless Imprudence Resulting in Damage to Property',
  'Reckless Imprudence Resulting in Slight Physical Injuries',
  'Reckless Imprudence Resulting in Less Serious Physical Injuries',
  'Reckless Imprudence Resulting in Serious Physical Injuries',
  'Reckless Imprudence Resulting in Homicide',
  'Reckless Imprudence Resulting in Damage to Property with Physical Injuries',
  'Reckless Imprudence Resulting in Homicide and Damage to Property',
  'Reckless Imprudence Resulting in Homicide with Physical Injuries and Damage to Property',
  'Reckless Imprudence Resulting in Multiple Homicide / Multiple Physical Injuries',
] as const;

export const PNP_STANDARD_CRIMES = [
  'MURDER',
  'HOMICIDE',
  'PHYSICAL INJURY',
  'RAPE',
  'ROBBERY',
  'THEFT',
  'CARNAPPING MC',
  'CARNAPPING MV',
  'SPECIAL COMPLEX CRIME',
  ...RECKLESS_IMPRUDENCE_CRIMES,
  'OTHERS',
] as const;

export const MODUS_OPTIONS = [
  'Shooting',
  'Stabbing',
  'Hacking',
  'Hitting w/ Hard Object',
  'Gang Rape',
  'Force Threat and Intimidation',
  'Others',
] as const;

export const STANDARD_MODUS_OPTIONS = [
  'Shooting',
  'Stabbing',
  'Hacking',
  'Hitting w/ Hard Object',
  'Gang Rape',
  'Force Threat and Intimidation',
] as const;

export type ModusOption = (typeof MODUS_OPTIONS)[number];

export interface PdfAttachment {
  id: string;
  name: string;
  size: number; // in bytes
  uploaded_at: string;
  url: string; // Blob URL, Base64 data URL, Supabase URL, or gdrive://<fileId>
  storage_path?: string;
  drive_file_id?: string;
  storage_provider?: 'google-drive' | 'supabase' | 'local';
  page_count?: number;
  mime_type?: string;
  document_type?:
    | 'General Case Folder'
    | 'Progress Report'
    | 'Spot Report'
    | 'IRF Blotter'
    | 'Sworn Statement'
    | 'Booking Sheet'
    | 'Evidence Inventory'
    | 'Inquest Transmittal';
}

export interface CaseRecord {
  id: string;
  case_id: string; // e.g., 'XV-02-INQ-26A-00001'
  blotter_number?: string; // PNP IRF / Blotter Entry (e.g., '2026-01-001')
  date_committed: string; // YYYY-MM-DD
  time_committed?: string; // e.g., '21:30H'
  title: string; // Case Title / Charge (e.g., 'Robbery with Homicide (RPC Art. 294)')
  victim_name: string; // Name of Victim / Complainant
  suspect_name?: string; // Name of Suspect / Respondent
  suspect_status?: SuspectStatus;
  ioc_name: string; // Investigator-on-Case (e.g., 'PMSg Ricardo Dalisay')
  station: string; // e.g., 'Caloocan City Police Station (CCPS)'
  substation_or_section?: string; // e.g., 'SIDMB / General Investigation Section'
  barangay?: string; // e.g., 'Brgy. 176 Bagong Silang', 'Brgy. 81 Monumento'
  incident_location?: string;
  status: CaseStatus;
  case_stage?: CaseStage;
  crime_classification?: CrimeClassification;
  modus?: string | null;
  priority?: CasePriority;
  category?: string; // e.g. 'Robbery', 'RA 9165 (Illegal Drugs)', 'RA 10591 (Firearms)', etc.
  prosecutor_docket_no?: string; // e.g., 'IS-CC-2026-0812' (Office of the City Prosecutor - Caloocan City)
  summary?: string;
  pdf_attachments: PdfAttachment[];
  created_by?: string | null;
  created_by_email?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null; // For soft-delete
}

export interface CaseFilter {
  searchQuery: string;
  status: CaseStatus | 'All';
  priority?: CasePriority | 'All';
  category: string | 'All';
  classification?: CrimeClassification | 'All';
  modus?: string | 'All';
  ioc?: string | 'All';
  barangay: string | 'All';
  dateFrom: string;
  dateTo: string;
  showDeleted?: boolean;
}

export type ViewMode = 'table' | 'grid';
export type SortField = 'created_at' | 'date_committed' | 'case_id' | 'title' | 'status' | 'updated_at' | 'barangay';
export type SortOrder = 'asc' | 'desc';

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  duration?: number;
}
