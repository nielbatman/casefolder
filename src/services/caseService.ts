import { supabase, checkSupabaseConnection, SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';
import type { CaseRecord, PdfAttachment } from '../types/case';
import { getInitialCaseDossiers } from '../utils/mockData';
import { blobToDataUrl } from '../utils/pdfGenerator';

const STORAGE_KEY = 'ccps_caloocan_case_dossiers_v2';

export const MAX_PDF_FILE_SIZE_MB = 100;
export const MAX_PDF_FILE_SIZE_BYTES = MAX_PDF_FILE_SIZE_MB * 1024 * 1024;

export interface DriveQuotaInfo {
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInDriveTrashBytes: number;
  remainingBytes: number;
  percentUsed: number;
  level: 'ok' | 'warning' | 'critical' | 'full';
}

export interface TransferProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  stage: 'preparing' | 'transferring' | 'finalizing';
}

export class CaseService {
  private static isSupabaseActive = false;
  private static hasCheckedConnection = false;

  public static async initConnection(): Promise<{ isCloud: boolean; message: string }> {
    const status = await checkSupabaseConnection();
    this.hasCheckedConnection = true;
    this.isSupabaseActive = status.connected && status.hasTable;

    if (this.isSupabaseActive) {
      return { isCloud: true, message: 'Connected to CCPS Supabase PostgreSQL (Cloud Mode Active)' };
    } else if (status.connected && !status.hasTable) {
      return { isCloud: false, message: 'Supabase reachable, but CCPS table is pending migration. Using Local Safe Storage.' };
    } else {
      return { isCloud: false, message: 'Using Caloocan CPS Local Safe Storage.' };
    }
  }

  public static async getCases(includeDeleted = false): Promise<{ cases: CaseRecord[]; source: 'cloud' | 'local' }> {
    if (!this.hasCheckedConnection) {
      await this.initConnection();
    }

    if (this.isSupabaseActive) {
      try {
        let query = supabase
          .from('case_folders')
          .select('*')
          .order('created_at', { ascending: false });

        if (!includeDeleted) {
          query = query.is('deleted_at', null);
        }

        const { data, error } = await query;
        if (!error && data) {
          const cases: CaseRecord[] = data.map((item) => ({
            ...item,
            pdf_attachments: Array.isArray(item.pdf_attachments) ? item.pdf_attachments : [],
          }));
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cases));
          } catch {
            // ignore
          }
          return { cases, source: 'cloud' };
        }
      } catch (err) {
        console.warn('Supabase fetch failed, falling back to local CCPS ledger:', err);
      }
    }

    // Local Storage Fallback
    const local = localStorage.getItem(STORAGE_KEY);
    if (!local) {
      const initial = getInitialCaseDossiers();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return {
        cases: includeDeleted ? initial : initial.filter((c) => !c.deleted_at),
        source: 'local',
      };
    }

    try {
      const parsed: CaseRecord[] = JSON.parse(local);
      return {
        cases: includeDeleted ? parsed : parsed.filter((c) => !c.deleted_at),
        source: 'local',
      };
    } catch {
      const initial = getInitialCaseDossiers();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return {
        cases: includeDeleted ? initial : initial.filter((c) => !c.deleted_at),
        source: 'local',
      };
    }
  }

  public static getNextCaseId(existingCases: CaseRecord[]): string {
    const yearShort = new Date().getFullYear().toString().slice(-2);
    const prefix = `XV-02-INQ-${yearShort}A-`;
    const sequenceNumbers = existingCases
      .map((c) => {
        if (c.case_id.startsWith(prefix)) {
          const numPart = parseInt(c.case_id.replace(prefix, ''), 10);
          return isNaN(numPart) ? 0 : numPart;
        }
        return 0;
      })
      .filter((n) => n > 0);

    const maxSeq = sequenceNumbers.length > 0 ? Math.max(...sequenceNumbers) : existingCases.length;
    const nextSeq = maxSeq + 1;
    return `${prefix}${String(nextSeq).padStart(5, '0')}`;
  }

  private static generateUuidV4(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private static async ensureActiveAal2Session(): Promise<{ userId: string; email: string | null }> {
    const [{ data: sessionData }, { data: aalData }] = await Promise.all([
      supabase.auth.getSession(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);

    if (!sessionData.session?.user || aalData?.currentLevel !== 'aal2') {
      throw new Error('Session expired, please sign out and sign in again.');
    }

    return {
      userId: sessionData.session.user.id,
      email: sessionData.session.user.email ?? null,
    };
  }

  private static isPlaceholderDocket(value?: string): boolean {
    const normalized = (value || '').trim().toUpperCase();
    return (
      !normalized ||
      normalized === 'N/A' ||
      normalized === 'NA' ||
      normalized === 'NONE' ||
      normalized === 'SETTLED' ||
      normalized === 'NO DOCKET'
    );
  }

  private static throwMappedWriteError(
    error: { code?: string; message?: string },
    fallbackMessage: string
  ): never {
    const msg = error.message || '';
    if (/case_stage|crime_classification|modus/i.test(msg)) {
      throw new Error(
        'Supabase table "case_folders" needs the new column (modus / case_stage / crime_classification). Open Cloud Database & Storage -> Copy SQL Schema and run it in Supabase SQL Editor.'
      );
    }
    if (error.code === '42501' || /row-level security policy/i.test(msg)) {
      throw new Error('Session expired, please sign out and sign in again.');
    }
    if (error.code === '23505' && /case_folders_case_id_key/i.test(msg)) {
      throw new Error(
        'Supabase still has the old unique constraint on Docket No. Run "ALTER TABLE public.case_folders DROP CONSTRAINT IF EXISTS case_folders_case_id_key;" in Supabase SQL Editor.'
      );
    }
    throw new Error(msg || fallbackMessage);
  }

  public static async createCase(caseData: Omit<CaseRecord, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>): Promise<CaseRecord> {
    const now = new Date().toISOString();
    let ownerId: string | null = caseData.created_by || null;
    let ownerEmail: string | null = caseData.created_by_email || null;

    if (this.isSupabaseActive) {
      const verified = await this.ensureActiveAal2Session();
      ownerId = verified.userId;
      ownerEmail = verified.email || ownerEmail;
    } else {
      const { data: userData } = await supabase.auth.getUser();
      ownerId = userData?.user?.id || ownerId;
      ownerEmail = userData?.user?.email || ownerEmail;
    }

    const normalizedCaseId = (caseData.case_id || '').trim() || 'N/A';

    const newRecord: CaseRecord = {
      ...caseData,
      case_id: normalizedCaseId,
      id: this.generateUuidV4(),
      station: 'Caloocan City Police Station (CCPS)',
      created_by: ownerId,
      created_by_email: ownerEmail,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    if (this.isSupabaseActive) {
      const insertPayload: Record<string, unknown> = {
        id: newRecord.id,
        case_id: newRecord.case_id,
        blotter_number: newRecord.blotter_number || '',
        date_committed: newRecord.date_committed,
        time_committed: newRecord.time_committed || '',
        title: newRecord.title,
        victim_name: newRecord.victim_name,
        suspect_name: newRecord.suspect_name || '',
        suspect_status: newRecord.suspect_status || 'Unknown',
        ioc_name: newRecord.ioc_name,
        station: newRecord.station,
        substation_or_section: newRecord.substation_or_section || 'SIDMB',
        barangay: newRecord.barangay || 'Caloocan City',
        incident_location: newRecord.incident_location || '',
        status: newRecord.status,
        case_stage: newRecord.case_stage || null,
        crime_classification: newRecord.crime_classification || null,
        priority: newRecord.priority || 'Standard',
        category: newRecord.category || 'General Offense',
        prosecutor_docket_no: newRecord.prosecutor_docket_no || '',
        summary: newRecord.summary || '',
        pdf_attachments: newRecord.pdf_attachments,
        created_by: ownerId,
        created_by_email: ownerEmail,
        created_at: newRecord.created_at,
        updated_at: newRecord.updated_at,
        deleted_at: null,
      };
      if (newRecord.modus && newRecord.modus.trim()) {
        insertPayload.modus = newRecord.modus.trim();
      }

      const { data, error } = await supabase
        .from('case_folders')
        .insert([insertPayload])
        .select()
        .single();

      if (error) {
        this.throwMappedWriteError(error, 'Failed to save case folder to Supabase.');
      }
      if (data) {
        newRecord.created_by = data.created_by ?? ownerId;
        newRecord.created_by_email = data.created_by_email ?? ownerEmail;
        newRecord.created_at = data.created_at ?? newRecord.created_at;
        newRecord.updated_at = data.updated_at ?? newRecord.updated_at;
      }
    }

    const local = localStorage.getItem(STORAGE_KEY);
    const existing: CaseRecord[] = local ? JSON.parse(local) : [];
    existing.unshift(newRecord);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));

    return newRecord;
  }

  public static async updateCase(id: string, updates: Partial<CaseRecord>): Promise<CaseRecord> {
    const now = new Date().toISOString();
    const { created_by: _ignoredCreator, created_by_email: _ignoredEmail, ...rawSafeUpdates } = updates;
    const safeUpdates: Partial<CaseRecord> = { ...rawSafeUpdates };
    if (typeof safeUpdates.case_id === 'string') {
      safeUpdates.case_id = safeUpdates.case_id.trim() || 'N/A';
    }

    if (this.isSupabaseActive) {
      await this.ensureActiveAal2Session();

      let { data, error } = await supabase
        .from('case_folders')
        .update({
          ...safeUpdates,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .maybeSingle();

      if (!data && !error && safeUpdates.case_id && !this.isPlaceholderDocket(safeUpdates.case_id)) {
        const retry = await supabase
          .from('case_folders')
          .update({
            ...safeUpdates,
            updated_at: now,
          })
          .eq('case_id', safeUpdates.case_id)
          .select()
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        this.throwMappedWriteError(error, 'Failed to update case folder.');
      }

      if (!data) {
        throw new Error('Permission denied: Only the uploader or an Admin can edit this case folder.');
      }
    }

    const local = localStorage.getItem(STORAGE_KEY);
    const existing: CaseRecord[] = local ? JSON.parse(local) : getInitialCaseDossiers();
    
    // Match by id OR by unique real case_id
    let index = existing.findIndex((c) => c.id === id);
    if (index === -1 && safeUpdates.case_id && !this.isPlaceholderDocket(safeUpdates.case_id)) {
      index = existing.findIndex((c) => c.case_id === safeUpdates.case_id);
    }
    if (index === -1 && id && !this.isPlaceholderDocket(id)) {
      index = existing.findIndex((c) => c.case_id === id);
    }

    let updated: CaseRecord;
    if (index !== -1) {
      updated = {
        ...existing[index],
        ...safeUpdates,
        updated_at: now,
      };
      existing[index] = updated;
    } else {
      // Upsert: Create or update safely without throwing error
      updated = {
        id: id || this.generateUuidV4(),
        case_id: updates.case_id || 'CCPS-RECORD',
        blotter_number: updates.blotter_number || '',
        date_committed: updates.date_committed || now.split('T')[0],
        title: updates.title || 'Official Case Record',
        victim_name: updates.victim_name || 'Complainant',
        ioc_name: updates.ioc_name || 'CCPS Investigator',
        station: updates.station || 'Caloocan City Police Station (CCPS)',
        status: updates.status || 'Under Investigation',
        pdf_attachments: updates.pdf_attachments || [],
        created_at: now,
        ...safeUpdates,
        updated_at: now,
      } as CaseRecord;
      existing.unshift(updated);
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    return updated;
  }

  public static async softDeleteCase(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.updateCase(id, { deleted_at: now });
  }

  public static async restoreCase(id: string): Promise<void> {
    await this.updateCase(id, { deleted_at: null });
  }

  public static async hardDeleteCase(id: string): Promise<void> {
    if (this.isSupabaseActive) {
      // Best-effort cleanup of Google Drive files before deleting the DB row
      try {
        const { data: existingRow } = await supabase
          .from('case_folders')
          .select('pdf_attachments')
          .eq('id', id)
          .maybeSingle();

        const attachments = Array.isArray(existingRow?.pdf_attachments)
          ? (existingRow.pdf_attachments as PdfAttachment[])
          : [];

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;

        if (token && attachments.length > 0) {
          for (const att of attachments) {
            const fileId =
              att.drive_file_id ||
              (att.url?.startsWith('gdrive://') ? att.url.replace('gdrive://', '') : undefined);
            if (!fileId) continue;

            await fetch(`${SUPABASE_URL}/functions/v1/drive-storage`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                apikey: SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ action: 'delete', fileId, caseRecordId: id }),
            }).catch(() => {});
          }
        }
      } catch {
        // Ignore cleanup errors and proceed to DB delete check
      }

      const { data, error } = await supabase
        .from('case_folders')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) {
        throw new Error(error.message || 'Failed to delete case folder.');
      }

      if (!data) {
        throw new Error('Permission denied: Only the uploader or an Admin can delete this case folder.');
      }
    }

    const local = localStorage.getItem(STORAGE_KEY);
    if (local) {
      const existing: CaseRecord[] = JSON.parse(local);
      const filtered = existing.filter((c) => c.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    }
  }

  public static async resolveAttachmentUrl(
    attachment: PdfAttachment,
    caseRecordId?: string,
    onProgress?: (progress: TransferProgress) => void
  ): Promise<string> {
    const rawUrl = attachment.url || '';

    const driveFileId =
      attachment.drive_file_id ||
      (rawUrl.startsWith('gdrive://') ? rawUrl.replace('gdrive://', '') : undefined);

    if (driveFileId) {
      onProgress?.({
        loadedBytes: 0,
        totalBytes: attachment.size || 0,
        percent: 5,
        stage: 'preparing',
      });

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        throw new Error('Authentication required to access Google Drive case file.');
      }

      const res = await fetch(`${SUPABASE_URL}/functions/v1/drive-storage`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'download',
          fileId: driveFileId,
          caseRecordId,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Unable to load PDF from Google Drive.');
      }

      const headerLen = Number(res.headers.get('content-length') || 0);
      const totalBytes = headerLen > 0 ? headerLen : attachment.size || 0;

      if (res.body && onProgress) {
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.byteLength;
            const percent =
              totalBytes > 0
                ? Math.min(98, Math.max(8, Math.round((receivedBytes / totalBytes) * 100)))
                : 50;
            onProgress({
              loadedBytes: receivedBytes,
              totalBytes: totalBytes || receivedBytes,
              percent,
              stage: 'transferring',
            });
          }
        }

        onProgress({
          loadedBytes: receivedBytes,
          totalBytes: totalBytes || receivedBytes,
          percent: 100,
          stage: 'finalizing',
        });

        const pdfBlob = new Blob(chunks, { type: 'application/pdf' });
        return URL.createObjectURL(pdfBlob);
      }

      const buffer = await res.arrayBuffer();
      const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
      onProgress?.({
        loadedBytes: pdfBlob.size,
        totalBytes: pdfBlob.size,
        percent: 100,
        stage: 'finalizing',
      });
      return URL.createObjectURL(pdfBlob);
    }

    if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
      return rawUrl;
    }

    let storagePath = attachment.storage_path;
    if (!storagePath && rawUrl.includes('/case-folders/')) {
      const afterBucket = rawUrl.split('/case-folders/')[1] || '';
      storagePath = decodeURIComponent(afterBucket.split('?')[0]);
    }

    if (storagePath) {
      try {
        const { data, error } = await supabase.storage
          .from('case-folders')
          .createSignedUrl(storagePath, 300);

        if (!error && data?.signedUrl) {
          return data.signedUrl;
        }
      } catch {
        // Fallback to rawUrl if storage signing fails
      }
    }

    return rawUrl;
  }

  public static async getGoogleDriveQuota(): Promise<DriveQuotaInfo | null> {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) return null;

      const res = await fetch(`${SUPABASE_URL}/functions/v1/drive-storage`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'quota' }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn('[GDrive Quota] Failed:', res.status, errText);
        return null;
      }

      const data = await res.json();
      if (typeof data?.limitBytes !== 'number' || typeof data?.usageBytes !== 'number') {
        console.warn('[GDrive Quota] Unexpected payload:', data);
        return null;
      }

      return data as DriveQuotaInfo;
    } catch (err) {
      console.warn('[GDrive Quota] Error:', err);
      return null;
    }
  }

  private static uploadFileWithXhr(
    uploadUrl: string,
    file: File,
    onProgress?: (progress: TransferProgress) => void
  ): Promise<{ id?: string }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/pdf');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(98, Math.max(10, Math.round((event.loaded / event.total) * 100)));
          onProgress?.({
            loadedBytes: event.loaded,
            totalBytes: event.total,
            percent: pct,
            stage: 'transferring',
          });
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.({
            loadedBytes: file.size,
            totalBytes: file.size,
            percent: 100,
            stage: 'finalizing',
          });
          try {
            resolve(JSON.parse(xhr.responseText || '{}'));
          } catch {
            reject(new Error('Google Drive returned an invalid response.'));
          }
          return;
        }

        const errText = xhr.responseText || '';
        if (xhr.status === 403 && errText.toLowerCase().includes('storagequotaexceeded')) {
          reject(
            new Error(
              'Google Drive storage is full (limit reached). Please empty Google Drive Trash, delete old files, or upgrade storage.'
            )
          );
          return;
        }
        reject(new Error(`Google Drive file upload failed (${xhr.status}): ${errText}`));
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading PDF to Google Drive.'));
      };

      xhr.send(file);
    });
  }

  private static async tryUploadToGoogleDrive(
    file: File,
    caseId: string,
    caseRecordId?: string,
    onProgress?: (progress: TransferProgress) => void
  ): Promise<PdfAttachment | null> {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return null;

    onProgress?.({
      loadedBytes: 0,
      totalBytes: file.size,
      percent: 5,
      stage: 'preparing',
    });

    let initRes: Response;
    try {
      initRes = await fetch(`${SUPABASE_URL}/functions/v1/drive-storage`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'init-upload',
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          fileSize: file.size,
          caseId,
          caseRecordId,
        }),
      });
    } catch {
      // Edge function not deployed/reachable yet; fall back to Supabase Storage
      return null;
    }

    if (initRes.status === 404) {
      return null;
    }

    const initJson = await initRes.json().catch(() => ({}));
    if (!initRes.ok) {
      const errMsg = String(initJson.error || '');
      if (errMsg.toLowerCase().includes('not configured')) {
        return null;
      }
      throw new Error(errMsg || 'Failed to initialize Google Drive upload.');
    }

    const uploadUrl = initJson.uploadUrl as string | undefined;
    if (!uploadUrl) {
      throw new Error('Google Drive upload session URL missing.');
    }

    const uploadedFile = await this.uploadFileWithXhr(uploadUrl, file, onProgress);
    if (!uploadedFile?.id) {
      throw new Error('Google Drive upload completed without returning a file ID.');
    }

    return {
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      name: file.name,
      size: file.size,
      uploaded_at: new Date().toISOString(),
      url: `gdrive://${uploadedFile.id}`,
      drive_file_id: uploadedFile.id as string,
      storage_provider: 'google-drive',
      page_count: 1,
      mime_type: 'application/pdf',
      document_type: 'General Case Folder',
    };
  }

  public static async processUploadedPdf(
    file: File,
    caseId: string,
    caseRecordId?: string,
    onProgress?: (progress: TransferProgress) => void
  ): Promise<PdfAttachment> {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      throw new Error('Invalid file format. Only PDF documents are allowed.');
    }

    if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
      throw new Error(`File exceeds the ${MAX_PDF_FILE_SIZE_MB}MB maximum size limit.`);
    }

    if (this.isSupabaseActive) {
      const driveAttachment = await this.tryUploadToGoogleDrive(
        file,
        caseId,
        caseRecordId,
        onProgress
      );
      if (driveAttachment) {
        return driveAttachment;
      }
    }

    onProgress?.({
      loadedBytes: Math.round(file.size * 0.4),
      totalBytes: file.size,
      percent: 40,
      stage: 'transferring',
    });

    let cloudUrl: string | undefined;
    let storagePath: string | undefined;

    if (this.isSupabaseActive) {
      try {
        const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        storagePath = `ccps/${caseId}/${Date.now()}_${cleanFileName}`;

        const { error: uploadError } = await supabase.storage
          .from('case-folders')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: true,
          });

        if (!uploadError) {
          const { data: publicUrlData } = supabase.storage
            .from('case-folders')
            .getPublicUrl(storagePath);

          cloudUrl = publicUrlData.publicUrl;
        }
      } catch (err) {
        console.warn('Supabase storage upload skipped/failed, using local blob:', err);
      }
    }

    const dataUrl = await blobToDataUrl(file);
    onProgress?.({
      loadedBytes: file.size,
      totalBytes: file.size,
      percent: 100,
      stage: 'finalizing',
    });

    return {
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      name: file.name,
      size: file.size,
      uploaded_at: new Date().toISOString(),
      url: cloudUrl || dataUrl,
      storage_path: storagePath,
      storage_provider: cloudUrl ? 'supabase' : 'local',
      page_count: 1,
      mime_type: 'application/pdf',
      document_type: 'General Case Folder',
    };
  }

  public static async seedToSupabase(cases: CaseRecord[]): Promise<boolean> {
    try {
      const recordsToInsert = cases.map((c) => ({
        id: c.id,
        case_id: c.case_id,
        blotter_number: c.blotter_number || '',
        date_committed: c.date_committed,
        time_committed: c.time_committed || '',
        title: c.title,
        victim_name: c.victim_name,
        suspect_name: c.suspect_name || '',
        suspect_status: c.suspect_status || 'Unknown',
        ioc_name: c.ioc_name,
        station: c.station || 'Caloocan City Police Station (CCPS)',
        substation_or_section: c.substation_or_section || 'SIDMB',
        barangay: c.barangay || 'Caloocan City',
        incident_location: c.incident_location || '',
        status: c.status,
        priority: c.priority || 'Standard',
        category: c.category || 'ROBBERY',
        prosecutor_docket_no: c.prosecutor_docket_no || '',
        summary: c.summary || '',
        pdf_attachments: c.pdf_attachments || [],
        created_at: c.created_at || new Date().toISOString(),
        updated_at: c.updated_at || new Date().toISOString(),
        deleted_at: c.deleted_at || null,
      }));

      const { error } = await supabase
        .from('case_folders')
        .upsert(recordsToInsert, { onConflict: 'id' });

      if (error) {
        console.error('Supabase seed error:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Failed to seed to Supabase:', err);
      return false;
    }
  }

  public static async resetToSampleData(): Promise<CaseRecord[]> {
    const initial = getInitialCaseDossiers();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    if (this.isSupabaseActive) {
      await this.seedToSupabase(initial);
    }
    return initial;
  }

  public static subscribeToChanges(onUpdate: () => void): () => void {
    const channel = supabase
      .channel('case_folders_realtime_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'case_folders' },
        () => {
          onUpdate();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }
}
