import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = atob(padded);
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

async function getGoogleAccessToken(): Promise<string> {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')?.trim();
  const refreshToken = Deno.env.get('GOOGLE_REFRESH_TOKEN')?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Google Drive credentials are not configured in Supabase Secrets.');
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to obtain Google Drive access token.');
  }

  return data.access_token as string;
}

async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const safeName = folderName.replace(/'/g, "\\'");
  const parentFilter = parentId ? ` and '${parentId}' in parents` : ` and 'root' in parents`;
  const q = `name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentFilter}`;

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`;
  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (Array.isArray(searchData.files) && searchData.files.length > 0) {
      return searchData.files[0].id as string;
    }
  }

  const createBody: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    createBody.parents = [parentId];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createBody),
  });

  const created = await createRes.json();
  if (!createRes.ok || !created.id) {
    throw new Error(created.error?.message || 'Failed to create Google Drive folder.');
  }
  return created.id as string;
}

async function getDriveStorageQuota(accessToken: string) {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota(limit,usage,usageInDrive,usageInDriveTrash)',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Unable to fetch Google Drive quota: ${errText}`);
  }

  const data = await res.json();
  const quota = data?.storageQuota || {};
  const limitBytes = quota.limit ? Number(quota.limit) : 15 * 1024 * 1024 * 1024;
  const usageBytes = Number(quota.usage || 0);
  const usageInDriveBytes = Number(quota.usageInDrive || 0);
  const usageInDriveTrashBytes = Number(quota.usageInDriveTrash || 0);
  const remainingBytes = Math.max(0, limitBytes - usageBytes);
  const percentUsed = limitBytes > 0 ? Math.min(100, (usageBytes / limitBytes) * 100) : 0;

  let level: 'ok' | 'warning' | 'critical' | 'full' = 'ok';
  if (remainingBytes <= 0 || percentUsed >= 99.5) {
    level = 'full';
  } else if (percentUsed >= 95) {
    level = 'critical';
  } else if (percentUsed >= 80) {
    level = 'warning';
  }

  return {
    limitBytes,
    usageBytes,
    usageInDriveBytes,
    usageInDriveTrashBytes,
    remainingBytes,
    percentUsed,
    level,
  };
}

async function resolveTargetFolderId(accessToken: string, caseId?: string): Promise<string> {
  const configuredRoot = Deno.env.get('GOOGLE_DRIVE_FOLDER_ID')?.trim();
  const rootId = configuredRoot || (await findOrCreateFolder(accessToken, 'CCPS Case Folders'));

  if (caseId && caseId.trim()) {
    const cleanCaseId = caseId.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    return findOrCreateFolder(accessToken, cleanCaseId, rootId);
  }
  return rootId;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ error: 'Missing Authorization token' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData?.user) {
      return jsonResponse({ error: 'Invalid or expired session' }, 401);
    }

    const jwtPayload = decodeJwtPayload(token);
    if (jwtPayload?.aal !== 'aal2') {
      return jsonResponse({ error: 'Google Authenticator (AAL2) verification required.' }, 403);
    }

    const user = userData.user;
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Check Admin status
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin =
      profile?.role === 'Admin' ||
      (user.email || '').toLowerCase() === 'roniel.deguzman@pnp.gov.ph';

    const body = await req.json();
    const action = body?.action as string;

    if (action === 'status') {
      const configured = Boolean(
        Deno.env.get('GOOGLE_CLIENT_ID') &&
          Deno.env.get('GOOGLE_CLIENT_SECRET') &&
          Deno.env.get('GOOGLE_REFRESH_TOKEN')
      );
      return jsonResponse({ configured });
    }

    if (action === 'quota') {
      const accessToken = await getGoogleAccessToken();
      const quota = await getDriveStorageQuota(accessToken);
      return jsonResponse(quota);
    }

    // Helper: verify user can access/modify a saved case record
    const assertCaseAccess = async (caseRecordId: string | undefined, fileId?: string) => {
      if (!caseRecordId) {
        if (!isAdmin) {
          throw new Error('Case record ID is required.');
        }
        return;
      }

      const { data: caseRow, error: caseError } = await adminClient
        .from('case_folders')
        .select('id, created_by, pdf_attachments')
        .eq('id', caseRecordId)
        .maybeSingle();

      if (caseError || !caseRow) {
        throw new Error('Case folder not found.');
      }

      if (!isAdmin && caseRow.created_by !== user.id) {
        throw new Error('Permission denied: Only the uploader or an Admin can access this file.');
      }

      if (fileId) {
        const attachments = Array.isArray(caseRow.pdf_attachments) ? caseRow.pdf_attachments : [];
        const ownsFile = attachments.some(
          (att: { drive_file_id?: string; url?: string }) =>
            att?.drive_file_id === fileId || att?.url === `gdrive://${fileId}`
        );
        if (!ownsFile) {
          throw new Error('File does not belong to this case folder.');
        }
      }
    };

    if (action === 'init-upload') {
      const fileName = (body?.fileName as string) || 'case_document.pdf';
      const mimeType = (body?.mimeType as string) || 'application/pdf';
      const fileSize = Number(body?.fileSize || 0);
      const caseId = (body?.caseId as string) || 'CCPS-TEMP';
      const caseRecordId = body?.caseRecordId as string | undefined;

      if (caseRecordId) {
        await assertCaseAccess(caseRecordId);
      }

      const accessToken = await getGoogleAccessToken();

      // Pre-check Google Drive free quota before starting upload
      try {
        const quota = await getDriveStorageQuota(accessToken);
        if (quota.limitBytes > 0 && (quota.remainingBytes <= 0 || (fileSize > 0 && fileSize > quota.remainingBytes))) {
          const usedGb = (quota.usageBytes / (1024 ** 3)).toFixed(2);
          const limitGb = (quota.limitBytes / (1024 ** 3)).toFixed(2);
          return jsonResponse(
            {
              error: `Google Drive storage is full (${usedGb} GB / ${limitGb} GB used). Please free up space or upgrade your Google Drive plan before uploading.`,
              code: 'STORAGE_QUOTA_EXCEEDED',
              quota,
            },
            507
          );
        }
      } catch {
        // Non-fatal if quota check fails; let Google Drive enforce during upload
      }

      const folderId = await resolveTargetFolderId(accessToken, caseId);

      const cleanName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const initHeaders: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
      };

      const origin = req.headers.get('origin');
      if (origin) {
        initHeaders['Origin'] = origin;
      }

      const initRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size',
        {
          method: 'POST',
          headers: initHeaders,
          body: JSON.stringify({
            name: cleanName,
            parents: [folderId],
            mimeType,
          }),
        }
      );

      if (!initRes.ok) {
        const errText = await initRes.text();
        throw new Error(`Google Drive upload init failed: ${errText}`);
      }

      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl) {
        throw new Error('Google Drive did not return an upload session URL.');
      }

      return jsonResponse({ uploadUrl, folderId, fileName: cleanName });
    }

    if (action === 'download') {
      const fileId = body?.fileId as string;
      const caseRecordId = body?.caseRecordId as string | undefined;
      if (!fileId) {
        return jsonResponse({ error: 'Missing fileId' }, 400);
      }

      await assertCaseAccess(caseRecordId, fileId);

      const accessToken = await getGoogleAccessToken();
      const driveRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      if (!driveRes.ok) {
        const errText = await driveRes.text();
        return jsonResponse({ error: `Google Drive download failed: ${errText}` }, driveRes.status);
      }

      return new Response(driveRes.body, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/pdf',
          'Cache-Control': 'private, max-age=300',
        },
      });
    }

    if (action === 'delete') {
      const fileId = body?.fileId as string;
      const caseRecordId = body?.caseRecordId as string | undefined;
      if (!fileId) {
        return jsonResponse({ error: 'Missing fileId' }, 400);
      }

      await assertCaseAccess(caseRecordId, fileId);

      const accessToken = await getGoogleAccessToken();
      const trashRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ trashed: true }),
        }
      );

      if (!trashRes.ok) {
        const errText = await trashRes.text();
        return jsonResponse({ error: `Google Drive delete failed: ${errText}` }, trashRes.status);
      }

      return jsonResponse({ deleted: true, fileId });
    }

    return jsonResponse({ error: 'Unknown action' }, 400);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.toLowerCase().includes('permission denied') ? 403 : 500;
    return jsonResponse({ error: message }, status);
  }
});
