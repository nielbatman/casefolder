import React, { useState, useRef, useEffect } from 'react';
import {
  MODUS_OPTIONS,
  PNP_STANDARD_CRIMES,
  RECKLESS_IMPRUDENCE_CRIMES,
  STANDARD_MODUS_OPTIONS,
  type CaseRecord,
  type CaseStage,
  type CaseStatus,
  type CrimeClassification,
  type PdfAttachment,
  type SuspectStatus,
} from '../types/case';
import {
  CaseService,
  MAX_PDF_FILE_SIZE_BYTES,
  MAX_PDF_FILE_SIZE_MB,
  type DriveQuotaInfo,
  type TransferProgress,
} from '../services/caseService';
import { formatFileSize, generateOfficialCasePdf } from '../utils/pdfGenerator';
import { IocSearchSelect } from './IocSearchSelect';
import { CaseSearchSelect } from './CaseSearchSelect';
import {
  X,
  UploadCloud,
  FileText,
  Trash2,
  Check,
  AlertCircle,
  Shield,
  Sparkles,
  Loader2,
  Calendar,
  User,
  UserX,
  PenTool,
  Plus
} from 'lucide-react';

export const CASE_STAGES: CaseStage[] = ['Consummated', 'Frustrated', 'Attempted'];

export const CRIME_CLASSIFICATIONS: CrimeClassification[] = [
  'Index Crime',
  'Non-Index Crime',
  'Vehicular Incident',
];

const INDEX_CRIME_PREFIXES = [
  'murder',
  'homicide',
  'serious physical injuries',
  'less serious physical injuries',
  'slight physical injuries',
  'physical injuries inflicted',
  'physical injury',
  'administering injurious substances',
  'mutilation',
  'rape',
  'qualified rape',
  'anti-rape law',
  'sexual assault',
  'qualified sexual assault',
  'robbery',
  'attempted and frustrated robbery',
  'anti-highway robbery',
  'theft',
  'qualified theft',
  'new anti-carnapping act',
  'carnapping',
  'kidnapping with homicide',
  'kidnapping with rape',
  'arson with homicide',
  'special complex crime',
];

const getDefaultClassificationForCrime = (crime: string): CrimeClassification => {
  const lower = crime.trim().toLowerCase();
  if (!lower || lower === 'others') return 'Non-Index Crime';
  if (
    lower.includes('reckless imprudence') ||
    lower.includes('simple imprudence') ||
    lower.includes('imprudence and negligence') ||
    RECKLESS_IMPRUDENCE_CRIMES.some((item) => item.toLowerCase() === lower)
  ) {
    return 'Vehicular Incident';
  }
  if (INDEX_CRIME_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return 'Index Crime';
  }
  return 'Non-Index Crime';
};

export const OFFENSE_SEPARATOR = ' | ';

export interface OffenseFormEntry {
  id: string;
  selectedCrime: string;
  customCrime: string;
  stage: CaseStage;
}

const normalizeSingleStage = (raw?: string): CaseStage => {
  const matched = CASE_STAGES.find(
    (st) => st.toLowerCase() === (raw || '').trim().toLowerCase()
  );
  return matched || 'Consummated';
};

export const parseOffensesFromRecord = (
  rawTitle?: string,
  rawStage?: string
): OffenseFormEntry[] => {
  const stageParts = (rawStage || '')
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const getStageAt = (idx: number): CaseStage =>
    normalizeSingleStage(stageParts[idx] || stageParts[0]);

  if (!rawTitle || !rawTitle.trim()) {
    return [{ id: 'offense-1', selectedCrime: '', customCrime: '', stage: getStageAt(0) }];
  }
  const trimmed = rawTitle.trim();
  const fullMatch = PNP_STANDARD_CRIMES.find(
    (c) => c !== 'OTHERS' && c.toLowerCase() === trimmed.toLowerCase()
  );
  if (fullMatch) {
    return [
      { id: 'offense-1', selectedCrime: fullMatch, customCrime: '', stage: getStageAt(0) },
    ];
  }

  const parts = trimmed.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) {
    return [{ id: 'offense-1', selectedCrime: '', customCrime: '', stage: getStageAt(0) }];
  }
  return parts.map((titlePart, idx) => {
    const matched = PNP_STANDARD_CRIMES.find(
      (c) => c !== 'OTHERS' && c.toLowerCase() === titlePart.toLowerCase()
    );
    if (matched) {
      return {
        id: `offense-${idx + 1}`,
        selectedCrime: matched,
        customCrime: '',
        stage: getStageAt(idx),
      };
    }
    return {
      id: `offense-${idx + 1}`,
      selectedCrime: 'OTHERS',
      customCrime: titlePart,
      stage: getStageAt(idx),
    };
  });
};

const getDefaultClassificationForOffenses = (list: OffenseFormEntry[]): CrimeClassification => {
  const resolved = list
    .map((item) => (item.selectedCrime === 'OTHERS' ? item.customCrime.trim() : item.selectedCrime.trim()))
    .filter(Boolean);

  if (resolved.length === 0) return 'Non-Index Crime';

  const classifications = resolved.map((crime) => getDefaultClassificationForCrime(crime));
  if (classifications.includes('Index Crime')) return 'Index Crime';
  if (classifications.includes('Vehicular Incident')) return 'Vehicular Incident';
  return 'Non-Index Crime';
};

export const CCPS_IOC_ROSTER = [
  'PSSg Dennis P Cano',
  'PSSg Arbie N Peralta',
  'PSSg Ariel T Dela Cruz',
  'PSSg Jeffrey L Dionaldo',
  'PSSg Karl B Piggangay',
  'PMSg Jenny Ryan G Rodriguez',
  'PMSg Jaypee S Alarcon',
  'PCpl Denver S Flores',
  'PSSg Joemar A Panigbatan',
  'PSSg Froilan C Dela Rosa',
  'PSSg Dennis Michael B Natividad',
  'PSSg Rocelyn R Benedicto',
  'PSSg Shirlyn M De Paz',
  'PSSg JAymee G Felipe',
  'PCpl Russel B Fernandez',
  'PCpl Esteephanie J Pascua',
  'PSSg Marvin V Gapiangao',
  'PMSg Michael O Formento',
  'PCpl Ahmer Diusseff R Marquez',
  'PSSg Randy A Magastino',
  'PMSg Armando O Bere',
  'PSSg Analyn T Ballogan',
  'PSSg Genevive P Huagon',
  'PSSg Janette I Pagallaman',
  'PSSg Katrina P Paran',
  'PSMS Marvin V Doctor',
  'PSSg Jomar T Ceria',
  'PSSg Allan A Saluta',
  'PSSg Manuel T Enmil',
  'Pat Dee Jay G Lalimarmo',
  'Pat Niño M Jomoc',
  'PSSg Edgar T Viado',
  'PSSg Romnick M Laceda',
  'PSMS Mark Andrew S Bartolome',
  'PSSg Ryan C Ocampo',
  'PSSg Van Anthony L Albores',
  'PSSg Joemer B Olipares',
  'PSSg William T Ramirez',
  'PSSg June O Gavilan',
  'PMSg Joselito S Custodio',
  'PSSg Jeftee D Tomilas',
  'PSSg Christian M Marciano',
  'PSSg Gilbert P Pascua',
  'PMSg Mary Joyce B Apada',
  'PSSg Jerson T Gamboa',
  'PCpl Jay-Pee B Getalado',
  'Pat Michael M Ciego',
  'PMSg June B Villaruz',
  'Pat Maria Jenica R Gumarang',
  'PCpl Ramrod P Reyes',
  'PSSg Regner S Tolentino',
  'PSSg Bayani B Auditor',
  'PSSg Emmanuel C Garcia',
  'PMSg Andrew E Cerdon',
  'PSSg Nodie O Bayhon',
  'PMSg Michael O Olpindo',
  'Others',
] as const;

const DEFAULT_IOC = CCPS_IOC_ROSTER[0];

const ATTACHMENT_DOCUMENT_TYPES: NonNullable<PdfAttachment['document_type']>[] = [
  'General Case Folder',
  'Progress Report',
  'Spot Report',
  'IRF Blotter',
  'Sworn Statement',
  'Booking Sheet',
  'Evidence Inventory',
  'Inquest Transmittal',
];

export interface IocFormEntry {
  id: string;
  selectedIoc: string;
  customIoc: string;
}

export const parseIocsFromRecord = (raw?: string): IocFormEntry[] => {
  if (!raw || !raw.trim()) {
    return [{ id: 'ioc-1', selectedIoc: DEFAULT_IOC, customIoc: '' }];
  }
  // Split by comma, slash, or semicolon
  const parts = raw.split(/[,;/]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) {
    return [{ id: 'ioc-1', selectedIoc: DEFAULT_IOC, customIoc: '' }];
  }
  return parts.map((name, idx) => {
    const matched = CCPS_IOC_ROSTER.find(
      (r) => r !== 'Others' && r.toLowerCase() === name.toLowerCase()
    );
    if (matched) {
      return { id: `ioc-${idx + 1}`, selectedIoc: matched, customIoc: '' };
    }
    return { id: `ioc-${idx + 1}`, selectedIoc: 'Others', customIoc: name };
  });
};

interface CaseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (caseData: Partial<CaseRecord>, newPdfs: PdfAttachment[]) => Promise<void>;
  editRecord?: CaseRecord | null;
  nextCaseId: string;
  driveQuota?: DriveQuotaInfo | null;
}

export const CaseFormModal: React.FC<CaseFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editRecord,
  nextCaseId,
  driveQuota = null,
}) => {
  const isEditing = Boolean(editRecord);

  // CCPS IOC Form Fields
  const [caseId, setCaseId] = useState('');
  const [blotterNumber, setBlotterNumber] = useState('');
  const [dateCommitted, setDateCommitted] = useState('');

  // Case / Charge Multi-Offense List (with per-offense Stage) + OTHERS pop-out
  const [offenseList, setOffenseList] = useState<OffenseFormEntry[]>([
    { id: 'offense-1', selectedCrime: '', customCrime: '', stage: 'Consummated' },
  ]);
  const [crimeClassification, setCrimeClassification] = useState<CrimeClassification>('Non-Index Crime');

  // Modus Dropdown + Others pop-out
  const [selectedModus, setSelectedModus] = useState<string>('');
  const [customModusInput, setCustomModusInput] = useState<string>('');

  const [victimName, setVictimName] = useState('');
  const [suspectName, setSuspectName] = useState('');
  const [suspectStatus, setSuspectStatus] = useState<SuspectStatus>('Arrested / Inquested');

  // Multiple IOC Support (Investigator-on-Case list)
  const [iocList, setIocList] = useState<IocFormEntry[]>([
    { id: 'ioc-1', selectedIoc: DEFAULT_IOC, customIoc: '' },
  ]);

  const [status, setStatus] = useState<CaseStatus>('Solved');
  const [summary, setSummary] = useState('');

  // PDF Attachments State
  const [existingAttachments, setExistingAttachments] = useState<PdfAttachment[]>([]);
  const [newAttachments, setNewAttachments] = useState<PdfAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    fileName: string;
    fileIndex: number;
    totalFiles: number;
    transfer: TransferProgress;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Validation Errors
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handlers for dynamic multiple offenses
  const handleAddOffense = () => {
    setOffenseList((prev) => [
      ...prev,
      {
        id: `offense-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        selectedCrime: '',
        customCrime: '',
        stage: 'Consummated',
      },
    ]);
  };

  const handleRemoveOffense = (id: string) => {
    if (offenseList.length <= 1) return;
    const nextList = offenseList.filter((item) => item.id !== id);
    setOffenseList(nextList);
    setCrimeClassification(getDefaultClassificationForOffenses(nextList));
  };

  const handleUpdateOffense = (
    id: string,
    field: 'selectedCrime' | 'customCrime' | 'stage',
    value: string
  ) => {
    const nextList = offenseList.map((item) => {
      if (item.id !== id) return item;
      if (field === 'selectedCrime') {
        return {
          ...item,
          selectedCrime: value,
          customCrime: value === 'OTHERS' ? item.customCrime : '',
        };
      }
      if (field === 'stage') {
        return { ...item, stage: value as CaseStage };
      }
      return { ...item, customCrime: value };
    });
    setOffenseList(nextList);
    if (field === 'selectedCrime') {
      setCrimeClassification(getDefaultClassificationForOffenses(nextList));
    }
    if (formErrors.offenses) {
      setFormErrors((prev) => {
        const copy = { ...prev };
        delete copy.offenses;
        return copy;
      });
    }
  };

  const getResolvedOffenseTitles = (): string[] => {
    return offenseList
      .map((item) =>
        item.selectedCrime === 'OTHERS'
          ? item.customCrime.trim().toUpperCase()
          : item.selectedCrime.trim()
      )
      .filter(Boolean);
  };

  const getResolvedCaseStageString = (): string => {
    const stages = offenseList
      .filter((item) =>
        item.selectedCrime === 'OTHERS' ? item.customCrime.trim() : item.selectedCrime.trim()
      )
      .map((item) => item.stage || 'Consummated');
    if (stages.length === 0) return 'Consummated';
    return stages.join(OFFENSE_SEPARATOR);
  };

  // Handlers for dynamic multiple IOCs
  const handleAddIoc = () => {
    const selectedValues = new Set(iocList.map((item) => item.selectedIoc));
    const nextAvailable =
      CCPS_IOC_ROSTER.find((officer) => officer !== 'Others' && !selectedValues.has(officer)) ||
      DEFAULT_IOC;
    setIocList((prev) => [
      ...prev,
      {
        id: `ioc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        selectedIoc: nextAvailable,
        customIoc: '',
      },
    ]);
  };

  const handleRemoveIoc = (id: string) => {
    if (iocList.length <= 1) return;
    setIocList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateIoc = (id: string, field: 'selectedIoc' | 'customIoc', value: string) => {
    setIocList((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return { ...item, [field]: value };
        }
        return item;
      })
    );
    if (formErrors.iocName) {
      setFormErrors((prev) => {
        const copy = { ...prev };
        delete copy.iocName;
        return copy;
      });
    }
  };

  const getResolvedIocNames = (): string[] => {
    return iocList
      .map((item) => (item.selectedIoc === 'Others' ? item.customIoc.trim() : item.selectedIoc.trim()))
      .filter(Boolean);
  };

  const getFinalIocString = (): string => {
    const names = getResolvedIocNames();
    return names.join(', ');
  };

  useEffect(() => {
    if (isOpen) {
      if (editRecord) {
        setCaseId(editRecord.case_id);
        setBlotterNumber(editRecord.blotter_number || '');
        setDateCommitted(editRecord.date_committed);

        // Parse single or multiple offenses with per-offense stages
        const parsedOffenses = parseOffensesFromRecord(editRecord.title, editRecord.case_stage);
        setOffenseList(parsedOffenses);

        setCrimeClassification(
          editRecord.crime_classification || getDefaultClassificationForOffenses(parsedOffenses)
        );

        const rawModus = (editRecord.modus || '').trim();
        if (!rawModus) {
          setSelectedModus('');
          setCustomModusInput('');
        } else {
          const matchedModus = STANDARD_MODUS_OPTIONS.find(
            (m) => m.toLowerCase() === rawModus.toLowerCase()
          );
          if (matchedModus) {
            setSelectedModus(matchedModus);
            setCustomModusInput('');
          } else {
            setSelectedModus('Others');
            setCustomModusInput(rawModus);
          }
        }

        setVictimName(editRecord.victim_name);
        setSuspectName(editRecord.suspect_name || '');
        setSuspectStatus(editRecord.suspect_status || 'At Large');
        setIocList(parseIocsFromRecord(editRecord.ioc_name));

        setStatus(editRecord.status);
        setSummary(editRecord.summary || '');
        setExistingAttachments(editRecord.pdf_attachments || []);
        setNewAttachments([]);
      } else {
        setCaseId('');
        setBlotterNumber('');
        setDateCommitted(new Date().toISOString().split('T')[0]);
        setOffenseList([
          { id: `offense-init-${Date.now()}`, selectedCrime: '', customCrime: '', stage: 'Consummated' },
        ]);
        setCrimeClassification('Non-Index Crime');
        setSelectedModus('');
        setCustomModusInput('');
        setVictimName('');
        setSuspectName('');
        setSuspectStatus('Arrested / Inquested');
        setIocList([{ id: `ioc-init-${Date.now()}`, selectedIoc: DEFAULT_IOC, customIoc: '' }]);
        setStatus('Solved');
        setSummary('');
        setExistingAttachments([]);
        setNewAttachments([]);
      }
      setFormErrors({});
      setUploadError(null);
    }
  }, [isOpen, editRecord, nextCaseId]);

  if (!isOpen) return null;

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await processFiles(Array.from(e.target.files));
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const processFiles = async (files: File[]) => {
    setUploadError(null);

    const trimmedVictim = victimName.trim();
    if (!trimmedVictim) {
      setUploadError('Please enter Name of Victim / Complainant first before attaching a PDF.');
      return;
    }

    setIsProcessingPdf(true);

    try {
      const added: PdfAttachment[] = [];
      const hasExistingFiles = existingAttachments.length + newAttachments.length > 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
          throw new Error(`"${file.name}" is not a valid PDF file.`);
        }
        if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
          throw new Error(`"${file.name}" exceeds the ${MAX_PDF_FILE_SIZE_MB}MB maximum size limit.`);
        }

        setUploadProgress({
          fileName: file.name,
          fileIndex: i + 1,
          totalFiles: files.length,
          transfer: { loadedBytes: 0, totalBytes: file.size, percent: 2, stage: 'preparing' },
        });

        const driveFolderLabel = trimmedVictim;

        const attachment = await CaseService.processUploadedPdf(
          file,
          driveFolderLabel,
          editRecord?.id,
          (transfer) => {
            setUploadProgress({
              fileName: file.name,
              fileIndex: i + 1,
              totalFiles: files.length,
              transfer,
            });
          }
        );
        attachment.document_type =
          hasExistingFiles || isEditing || i > 0 ? 'Progress Report' : 'General Case Folder';
        added.push(attachment);
      }

      setNewAttachments((prev) => [...prev, ...added]);
      if (added.length > 0) {
        setFormErrors((prev) => {
          if (!prev.pdf) return prev;
          const copy = { ...prev };
          delete copy.pdf;
          return copy;
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setUploadError(msg);
    } finally {
      setIsProcessingPdf(false);
      setUploadProgress(null);
    }
  };

  // Generate Official PNP CCPS Case Folder PDF
  const handleGenerateOfficialCcpsPdf = () => {
    const finalTitle = getResolvedOffenseTitles().join(OFFENSE_SEPARATOR) || 'UNSPECIFIED OFFENSE';
    const finalModus = selectedModus === 'Others' ? customModusInput.trim() : selectedModus.trim();
    const finalIoc = getFinalIocString() || 'CCPS Investigator';

    const pdfBlob = generateOfficialCasePdf({
      caseId: caseId || 'CCPS-2026-TEMP',
      blotterNumber: blotterNumber || 'IRF-CCPS-PENDING',
      title: finalTitle,
      dateCommitted: dateCommitted || new Date().toISOString().split('T')[0],
      victimName: victimName || 'Complainant / Victim',
      suspectName: suspectName.trim() || undefined,
      suspectStatus: suspectStatus,
      iocName: finalIoc,
      status,
      caseStage: getResolvedCaseStageString(),
      crimeClassification,
      modus: finalModus || undefined,
      summary: summary || 'Operatives of Caloocan City Police Station responded to the incident scene and conducted initial investigation.',
    });

    const objectUrl = URL.createObjectURL(pdfBlob);
    const generatedAttachment: PdfAttachment = {
      id: `gen-ccps-pdf-${Date.now()}`,
      name: `${caseId || 'CCPS'}_PNP_Case_Folder_Docket.pdf`,
      size: pdfBlob.size,
      uploaded_at: new Date().toISOString(),
      url: objectUrl,
      page_count: 1,
      mime_type: 'application/pdf',
      document_type: 'General Case Folder',
    };

    setNewAttachments((prev) => [...prev, generatedAttachment]);
  };

  const handleRemoveExistingAttachment = (attId: string) => {
    setExistingAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const handleRemoveNewAttachment = (attId: string) => {
    setNewAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const handleUpdateAttachmentType = (
    attId: string,
    isExisting: boolean,
    docType: NonNullable<PdfAttachment['document_type']>
  ) => {
    if (isExisting) {
      setExistingAttachments((prev) =>
        prev.map((a) => (a.id === attId ? { ...a, document_type: docType } : a))
      );
    } else {
      setNewAttachments((prev) =>
        prev.map((a) => (a.id === attId ? { ...a, document_type: docType } : a))
      );
    }
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!dateCommitted) errors.dateCommitted = 'Date Committed is required';

    const hasUnselectedOffense = offenseList.some((item) => !item.selectedCrime.trim());
    const hasEmptyCustomOffense = offenseList.some(
      (item) => item.selectedCrime === 'OTHERS' && !item.customCrime.trim()
    );
    if (hasUnselectedOffense) {
      errors.offenses = 'Please select an Offense / Charge for each row (or remove extra blank rows).';
    } else if (hasEmptyCustomOffense) {
      errors.offenses = 'Please manually enter the specific case / charge name for OTHERS.';
    } else if (getResolvedOffenseTitles().length === 0) {
      errors.offenses = 'Please select or enter at least one Offense / Charge.';
    }

    if (!victimName.trim()) errors.victimName = 'Name of Complainant / Victim is required';

    // Validate IOCs
    const emptyCustomIoc = iocList.some((item) => item.selectedIoc === 'Others' && !item.customIoc.trim());
    if (emptyCustomIoc) {
      errors.iocName = 'Please enter the Rank and Name of each custom IOC';
    } else if (getResolvedIocNames().length === 0) {
      errors.iocName = 'Please select or enter at least one Investigator-on-Case';
    }

    if (existingAttachments.length + newAttachments.length === 0) {
      errors.pdf = 'Please upload at least one PDF case folder file before saving.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const resolvedTitles = getResolvedOffenseTitles();
      const finalTitle = resolvedTitles.join(OFFENSE_SEPARATOR);
      const finalCategory =
        offenseList.length === 1
          ? offenseList[0].selectedCrime
          : resolvedTitles.join(OFFENSE_SEPARATOR);
      const finalModus =
        selectedModus === 'Others'
          ? customModusInput.trim()
          : selectedModus.trim();

      const finalIoc = getFinalIocString();

      const allAttachments = [...existingAttachments, ...newAttachments];
      const newPdfsToUpload = [...newAttachments];

      const hadExistingModus = Boolean(editRecord?.modus?.trim());
      const modusPayload = finalModus
        ? { modus: finalModus }
        : hadExistingModus
          ? { modus: null }
          : {};

      await onSave(
        {
          case_id: caseId.trim() || 'N/A',
          blotter_number: blotterNumber.trim(),
          title: finalTitle,
          date_committed: dateCommitted,
          victim_name: victimName.trim(),
          suspect_name: suspectName.trim() || undefined,
          suspect_status: suspectStatus,
          ioc_name: finalIoc,
          station: 'Caloocan City Police Station (CCPS)',
          status,
          case_stage: getResolvedCaseStageString(),
          crime_classification: crimeClassification,
          ...modusPayload,
          category: finalCategory,
          summary: summary.trim(),
          pdf_attachments: allAttachments,
        },
        newPdfsToUpload
      );
      onClose();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : String(err);
      setUploadError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalAttachments = existingAttachments.length + newAttachments.length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="w-full sm:max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden animate-slide-up sm:animate-fade-in"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              <span className="text-[11px] font-mono uppercase text-blue-600 dark:text-blue-400 font-bold">
                CALOOCAN CITY POLICE STATION • SIDMS
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 mt-0.5">
              <Shield className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              {isEditing ? `Edit Case Docket: ${editRecord?.case_id}` : 'Encode New CCPS Case Folder (IOC Entry)'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">

          {/* Row 1: CCPS Docket No & PNP IRF/Blotter Entry No */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Case Docket No.
              </label>
              <input
                type="text"
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                placeholder="XV-02-INQ-26A-00001"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Blotter Entry No.
              </label>
              <input
                type="text"
                value={blotterNumber}
                onChange={(e) => setBlotterNumber(e.target.value)}
                placeholder="2026-01-001"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
              />
            </div>
          </div>

          {/* Row 2: Date Committed & Crime Classification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Date Committed</span> <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={dateCommitted}
                onChange={(e) => setDateCommitted(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
              />
              {formErrors.dateCommitted && (
                <p className="text-xs text-rose-500 dark:text-rose-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {formErrors.dateCommitted}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Classification <span className="text-rose-500">*</span>
              </label>
              <select
                value={crimeClassification}
                onChange={(e) => setCrimeClassification(e.target.value as CrimeClassification)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 cursor-pointer"
              >
                {CRIME_CLASSIFICATIONS.map((cls) => (
                  <option key={cls} value={cls} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Multi-Offense (with per-offense Stage of Case) & Modus */}
          <div className="space-y-4">
            {/* Case Title / Charge (Multi-Offense Searchable Dropdown + Stage + OTHERS pop-out) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Case / Offense <span className="text-rose-500">*</span>
                </label>
                <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 pr-1">
                  Stage of Case
                </span>
              </div>

              <div className="space-y-2">
                {offenseList.map((offenseItem) => (
                  <div key={offenseItem.id} className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <CaseSearchSelect
                        value={offenseItem.selectedCrime}
                        options={PNP_STANDARD_CRIMES}
                        onChange={(nextCrime) =>
                          handleUpdateOffense(offenseItem.id, 'selectedCrime', nextCrime)
                        }
                        placeholder="Search CIRAS offense (e.g. Murder, 9165, Theft, Reckless)..."
                      />

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={offenseItem.stage}
                          onChange={(e) =>
                            handleUpdateOffense(offenseItem.id, 'stage', e.target.value)
                          }
                          aria-label="Stage of Case"
                          title="Stage of Case"
                          className="flex-1 sm:w-36 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 cursor-pointer"
                        >
                          {CASE_STAGES.map((stage) => (
                            <option key={stage} value={stage} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                              {stage}
                            </option>
                          ))}
                        </select>

                        {offenseList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOffense(offenseItem.id)}
                            className="p-2.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer flex-shrink-0"
                            title="Remove this offense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Pop-out Box when OTHERS is selected */}
                    {offenseItem.selectedCrime === 'OTHERS' && (
                      <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/40 shadow-sm animate-slide-down space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                          <PenTool className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                          <span>Manual Offense Entry (Pop-out Box)</span>
                        </div>
                        <input
                          type="text"
                          autoFocus
                          value={offenseItem.customCrime}
                          onChange={(e) =>
                            handleUpdateOffense(offenseItem.id, 'customCrime', e.target.value)
                          }
                          placeholder="Enter specific offense or charge (e.g. VIOLATION OF CITY ORDINANCE)..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-blue-300 dark:border-blue-400/60 text-slate-900 dark:text-white text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddOffense}
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Offense</span>
              </button>

              {formErrors.offenses && (
                <p className="text-xs text-rose-500 dark:text-rose-400 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{formErrors.offenses}</span>
                </p>
              )}
            </div>

            {/* Modus Operandi (Dropdown + Others manual pop-out) */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Modus
              </label>

              <select
                value={selectedModus}
                onChange={(e) => {
                  const nextModus = e.target.value;
                  setSelectedModus(nextModus);
                  if (nextModus !== 'Others') {
                    setCustomModusInput('');
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 cursor-pointer"
              >
                <option value="" className="bg-white text-slate-500 dark:bg-slate-900 dark:text-slate-400 py-1">
                  -- Select Modus --
                </option>
                {MODUS_OPTIONS.map((modus) => (
                  <option key={modus} value={modus} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 py-1">
                    {modus}
                  </option>
                ))}
              </select>

              {/* Pop-out Box when Others is selected */}
              {selectedModus === 'Others' && (
                <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/40 shadow-sm animate-slide-down space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                    <PenTool className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                    <span>Manual Modus Entry (Pop-out Box)</span>
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={customModusInput}
                    onChange={(e) => setCustomModusInput(e.target.value)}
                    placeholder="Enter specific modus (e.g. Akyat-Bahay, Snatching, Budol-Budol)..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-blue-300 dark:border-blue-400/60 text-slate-900 dark:text-white text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Row 4: Name of Victim, Suspect & Name of IOC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            {/* Left Column: Victim & Suspect (placed exactly where user indicated) */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Name of Victim / Complainant</span> <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={victimName}
                  onChange={(e) => setVictimName(e.target.value)}
                  placeholder="e.g. Clarissa Tan y Mendoza, People of the Philippines"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
                />
                {formErrors.victimName && (
                  <p className="text-xs text-rose-500 dark:text-rose-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {formErrors.victimName}
                  </p>
                )}
              </div>

              {/* Name of Suspect / Respondent (Optional) */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <UserX className="w-3.5 h-3.5 text-slate-400" />
                  <span>Name of Suspect / Respondent</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={suspectName}
                    onChange={(e) => setSuspectName(e.target.value)}
                    placeholder="e.g. Danilo Santos y Castro @ 'Danny', Unidentified"
                    className="sm:col-span-2 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
                  />
                  <select
                    value={suspectStatus}
                    onChange={(e) => setSuspectStatus(e.target.value as SuspectStatus)}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 cursor-pointer shadow-xs"
                    title="Suspect Status"
                  >
                    <option value="Arrested / Inquested">Arrested</option>
                    <option value="At Large">At Large</option>
                    <option value="Detained at CCPS">Detained</option>
                    <option value="Referred to Prosecutor">Referred</option>
                    <option value="Released">Released</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Name of IOC (Investigator-on-Case)</span> <span className="text-rose-500">*</span>
              </label>

              {/* Clean stacked IOC dropdowns */}
              <div className="space-y-2">
                {iocList.map((iocItem) => (
                  <div key={iocItem.id} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <IocSearchSelect
                        value={iocItem.selectedIoc}
                        options={CCPS_IOC_ROSTER}
                        onChange={(selected) => handleUpdateIoc(iocItem.id, 'selectedIoc', selected)}
                      />

                      {iocList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveIoc(iocItem.id)}
                          className="p-2.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer flex-shrink-0"
                          title="Remove this IOC"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Pop-out manual input box when "Others" is selected */}
                    {iocItem.selectedIoc === 'Others' && (
                      <input
                        type="text"
                        value={iocItem.customIoc}
                        onChange={(e) => handleUpdateIoc(iocItem.id, 'customIoc', e.target.value)}
                        placeholder="Enter Rank and Name of IOC (e.g. PCpl Juan Dela Cruz)..."
                        className="w-full px-3.5 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700/80 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 shadow-inner"
                        autoFocus
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Single, simple Add IOC button */}
              <button
                type="button"
                onClick={handleAddIoc}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add IOC</span>
              </button>

              {formErrors.iocName && (
                <p className="text-xs text-rose-500 dark:text-rose-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {formErrors.iocName}
                </p>
              )}
            </div>
          </div>

          {/* Row 5: Case Status Dropdown */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Case Status <span className="text-rose-500">*</span>
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CaseStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
            >
              <option value="Solved" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">Solved</option>
              <option value="Cleared" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">Cleared</option>
              <option value="Under Investigation" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">Under Investigation</option>
              <option value="Amicably Settled" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">Amicably Settled</option>
            </select>
          </div>

          {/* Row 6: Summary / Notes (temporarily hidden)
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Investigative Summary & Notes
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Initial details, evidence seized, or actions taken by Caloocan CPS operatives..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 resize-none"
            />
          </div>
          */}

          {/* Row 7: PDF Attachment Drag & Drop Dropzone */}
          <div className="pt-1">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                PDF Case Folder Attachment <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                disabled={isProcessingPdf}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-dashed border-blue-400 dark:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-blue-600 dark:text-blue-400 text-xs font-semibold transition-colors cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add File</span>
              </button>
            </div>

            {driveQuota && driveQuota.level !== 'ok' && (
              <div
                className={`mb-2.5 p-3 rounded-xl border text-xs flex items-start gap-2 ${driveQuota.level === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200'
                  : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-200'
                  }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {driveQuota.level === 'full'
                      ? 'Google Drive Storage Full!'
                      : driveQuota.level === 'critical'
                        ? 'Google Drive Storage Almost Full!'
                        : 'Google Drive Storage Warning:'}
                  </span>{' '}
                  {(driveQuota.usageBytes / 1024 ** 3).toFixed(2)} GB /{' '}
                  {(driveQuota.limitBytes / 1024 ** 3).toFixed(2)} GB used (
                  {driveQuota.percentUsed.toFixed(1)}%).
                </div>
              </div>
            )}

            {/* Dropzone container */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all duration-200 ${isDragging
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10 scale-[1.01]'
                : formErrors.pdf
                  ? 'border-rose-400 dark:border-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20'
                  : 'border-slate-300 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500 bg-slate-50/80 hover:bg-slate-100/80 dark:bg-slate-950/40 dark:hover:bg-slate-950/70'
                }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
              />

              <div className="flex flex-col items-center justify-center gap-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/20">
                  {isProcessingPdf ? (
                    <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                  ) : (
                    <UploadCloud className="w-5 h-5" />
                  )}
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isDragging ? 'Drop CCPS Case Folder PDF here...' : 'Drag & drop Case Folder PDF or click to browse'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Single or multi-page PDF documents (max {MAX_PDF_FILE_SIZE_MB}MB per file)
                  </p>
                  {!victimName.trim() && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 font-medium">
                      Tip: Enter Name of Victim first to name the Google Drive folder after the victim.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Live Upload Progress Bar */}
            {isProcessingPdf && uploadProgress && (
              <div className="mt-3 p-3.5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-700/60 shadow-xs animate-fade-in">
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {uploadProgress.transfer.stage === 'preparing'
                        ? 'Preparing upload:'
                        : uploadProgress.transfer.stage === 'finalizing'
                          ? 'Finalizing:'
                          : `Uploading${uploadProgress.totalFiles > 1 ? ` (${uploadProgress.fileIndex}/${uploadProgress.totalFiles})` : ''}:`}{' '}
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {uploadProgress.fileName}
                      </span>
                    </span>
                  </div>
                  <span className="font-mono font-extrabold text-blue-700 dark:text-blue-300 shrink-0">
                    {uploadProgress.transfer.percent}%
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${uploadProgress.transfer.percent}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 transition-all duration-150"
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1.5">
                  <span>
                    {formatFileSize(uploadProgress.transfer.loadedBytes)} /{' '}
                    {formatFileSize(uploadProgress.transfer.totalBytes)}
                  </span>
                  <span>Google Drive Secure Transfer</span>
                </div>
              </div>
            )}

            {uploadError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 flex items-center gap-1.5 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{uploadError}</span>
              </p>
            )}

            {formErrors.pdf && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{formErrors.pdf}</span>
              </p>
            )}

            {/* List of Attached PDF Files */}
            {totalAttachments > 0 && (
              <div className="mt-3 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Attached Case Exhibits ({totalAttachments}):
                </span>

                {existingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{att.name}</p>
                        <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {formatFileSize(att.size)} • Verified CCPS Exhibit
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <select
                        value={att.document_type || 'General Case Folder'}
                        onChange={(e) =>
                          handleUpdateAttachmentType(
                            att.id,
                            true,
                            e.target.value as NonNullable<PdfAttachment['document_type']>
                          )
                        }
                        aria-label="Document type"
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        {ATTACHMENT_DOCUMENT_TYPES.map((docType) => (
                          <option key={docType} value={docType}>
                            {docType}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveExistingAttachment(att.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Remove attachment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {newAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-600/30"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-blue-900 dark:text-blue-200 truncate">{att.name}</p>
                        <p className="text-[10px] font-mono text-blue-600 dark:text-blue-400/80">
                          {formatFileSize(att.size)} • Ready to save
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <select
                        value={att.document_type || 'Progress Report'}
                        onChange={(e) =>
                          handleUpdateAttachmentType(
                            att.id,
                            false,
                            e.target.value as NonNullable<PdfAttachment['document_type']>
                          )
                        }
                        aria-label="Document type"
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700 text-[11px] font-semibold text-blue-900 dark:text-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        {ATTACHMENT_DOCUMENT_TYPES.map((docType) => (
                          <option key={docType} value={docType}>
                            {docType}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveNewAttachment(att.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Remove attachment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  disabled={isProcessingPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add File (Progress / Exhibit PDF)</span>
                </button>
              </div>
            )}
          </div>

        </form>

        {/* Modal Footer Actions: Min 44px tap targets */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-200/80 hover:bg-slate-200 dark:text-slate-300 dark:hover:text-white dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || isProcessingPdf}
            className="min-h-[44px] flex items-center gap-2 px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 active:scale-95 transition-all shadow-glow-primary border border-blue-400/30 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving to CCPS Ledger...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Save</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
