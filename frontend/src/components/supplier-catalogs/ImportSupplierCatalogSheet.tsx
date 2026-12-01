'use client';
import { useState, useRef, useCallback } from 'react';
import { X, Upload, FileText, FileSpreadsheet, FileImage, File, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { useCreateSupplierCatalog } from '@/hooks/useSupplierCatalogs';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 3;
const ACCEPTED = '.jpg,.jpeg,.png,.gif,.webp,.tiff,.bmp,.pdf';

function getFileIcon(file: File) {
  if (file.type.startsWith('image/')) return FileImage;
  if (file.type === 'application/pdf') return FileText;
  if (file.type.includes('spreadsheet') || file.type.includes('excel') || file.type === 'text/csv') return FileSpreadsheet;
  return File;
}
function formatSize(b: number) { if (b < 1024) return `${b} B`; if (b < 1024*1024) return `${(b/1024).toFixed(1)} KB`; return `${(b/1024/1024).toFixed(1)} MB`; }

export function ImportSupplierCatalogSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('catalogImports');
  const tCommon = useTranslations('common');
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(() => { const d=new Date(); return `Catalog-${d.getDate()}-${d.toLocaleDateString('en-US',{month:'short'})}-${d.getFullYear()}`; });
  const [sourceType, setSourceType] = useState<'FILE'|'TEXT'>('FILE');
  const [rawText, setRawText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [errors, setErrors] = useState<{name?:string;files?:string;text?:string}>({});
  const { mutate: createCatalog, isPending } = useCreateSupplierCatalog();

  const handleFiles = useCallback((list: FileList | File[] | null) => {
    const arr = Array.from(list ?? []);
    if (!arr.length) return;
    const valid: File[] = [];
    const pv: string[] = [];
    let sizeErr=0;
    for (const f of arr) {
      if (f.size > MAX_FILE_SIZE) { sizeErr++; continue; }
      if (files.some(x=>x.name===f.name && x.size===f.size)) continue;
      if (files.length+valid.length>=MAX_FILES) break;
      valid.push(f);
      pv.push(f.type.startsWith('image/')? URL.createObjectURL(f):'');
    }
    if (sizeErr) setErrors(e=>({...e, files: t('fileTooLarge', { count: sizeErr }) }));
    if (valid.length) {
      setFiles(p=>[...p,...valid]);
      setPreviews(p=>[...p,...pv]);
      setErrors(e=>({...e, files:undefined}));
    }
  },[files, t]);

  const removeFile = (i:number) => {
    setFiles(p=>p.filter((_,idx)=>idx!==i));
    setPreviews(p=>{ const u=p[i]; if(u) URL.revokeObjectURL(u); return p.filter((_,idx)=>idx!==i);});
  };

  const validate0 = () => {
    const e: typeof errors = {};
    if (!name.trim()||name.trim().length<3) e.name=t('nameMinLength');
    else if (name.trim().length>32) e.name=t('nameMaxLength');
    if (sourceType==='FILE' && files.length===0) e.files=t('pleaseSelectAtLeastOneFile');
    if (sourceType==='TEXT'){
      if (!rawText.trim()) e.text=t('pleaseEnterCatalogText');
      else if (rawText.trim().length<50) e.text=t('catalogTextMinLength');
      else { const w=rawText.trim().match(/\b[a-zA-Z]{3,}\b/g); if(!w||w.length<3) e.text=t('catalogTextMinWords');}
    }
    setErrors(e);
    return Object.keys(e).length===0;
  };

  const handleNext = () => { if (validate0()) setStep(1); };
  const handleSubmit = () => {
    const fd=new FormData();
    fd.append('name', name.trim());
    fd.append('sourceType', sourceType);
    if (sourceType==='FILE'){ files.forEach(f=>fd.append('file',f)); } else { fd.append('rawText', rawText.trim());}
    createCatalog(fd,{ onSuccess: ()=>{ handleClose(); }});
  };
  const handleClose = () => {
    setStep(0); setName(()=>{const d=new Date(); return `Catalog-${d.getDate()}-${d.toLocaleDateString('en-US',{month:'short'})}-${d.getFullYear()}`;});
    setSourceType('FILE'); setRawText(''); previews.forEach(u=>{if(u) URL.revokeObjectURL(u);}); setFiles([]); setPreviews([]); setErrors({}); onClose();
  };
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={handleClose} />
      <div className="relative ml-auto h-[100dvh] w-full max-w-[560px] sm:w-[560px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{t('importCatalog')}</h2>
          <button type="button" onClick={handleClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"><X size={15}/></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step===0 && (
            <div className="space-y-5">
              <FormInput label={t('catalogName')} placeholder={t('catalogNamePlaceholder')} value={name} onChange={(e)=>{setName(e.target.value); setErrors(p=>({...p,name:undefined}));}} error={errors.name} />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">{sourceType==='FILE'? t('uploadFiles'): t('catalogText')}</label>
                  <button type="button" role="switch" aria-checked={sourceType==='TEXT'} onClick={()=>setSourceType(sourceType==='FILE'?'TEXT':'FILE')} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{t('file')}</span>
                    <span className={`relative inline-block w-9 h-5 rounded-full transition-colors ${sourceType==='TEXT'?'bg-primary':'bg-muted-foreground/30'}`}>
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${sourceType==='TEXT'?'translate-x-4':'translate-x-0'}`} />
                    </span>
                    <span>{t('text')}</span>
                  </button>
                </div>
                {sourceType==='FILE' && (
                  <>
                    <div onClick={()=>fileRef.current?.click()} onDragOver={(e)=>e.preventDefault()} onDrop={(e)=>{e.preventDefault(); handleFiles(e.dataTransfer.files);}} className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary transition-colors">
                      <Upload className="mx-auto mb-3 text-muted-foreground" size={32} />
                      <p className="text-sm font-medium mb-1">{t('dropOrClick')}</p>
                      <p className="text-xs text-muted-foreground">{t('filesSelected',{count:files.length})}</p>
                      <p className="text-xs text-muted-foreground mt-2">{t('supportedFormats')}</p>
                    </div>
                    <input ref={fileRef} type="file" multiple accept={ACCEPTED} className="hidden" onChange={(e)=>handleFiles(e.target.files)} />
                    {errors.files && <p className="text-xs text-destructive flex items-center gap-1"><AlertCircle size={12}/>{errors.files}</p>}
                    {files.length>0 && (
                      <div className="space-y-1.5">
                        {files.map((file,i)=>{ const Icon=getFileIcon(file); const preview=previews[i]; return (
                          <div key={`${file.name}-${i}`} className="flex items-center gap-2.5 py-1.5">
                            <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded bg-muted relative">
                              {preview ? <Image src={preview} alt={file.name} fill unoptimized className="object-cover rounded" /> : <Icon size={18} className="text-muted-foreground" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm truncate">{file.name}</p>
                              <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
                            </div>
                            <button type="button" onClick={()=>removeFile(i)} className="p-0.5 hover:text-foreground text-muted-foreground shrink-0"><X size={13}/></button>
                          </div>
                        );})}
                      </div>
                    )}
                  </>
                )}
                {sourceType==='TEXT' && (
                  <FormTextarea value={rawText} onChange={(e)=>{setRawText(e.target.value); setErrors(p=>({...p,text:undefined}));}} placeholder={t('catalogText')} rows={8} error={errors.text} />
                )}
              </div>
            </div>
          )}
          {step===1 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border divide-y divide-border">
                <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('confirmCatalog')}</span>
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold truncate">{name}</p>
                    <span className="shrink-0 text-xs font-medium bg-muted px-2.5 py-1 rounded-full">{sourceType==='FILE'?t('fileUpload'):t('textEntry')}</span>
                  </div>
                </div>
                {sourceType==='TEXT' && rawText.trim() && (
                  <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('confirmCatalogText')}</span>
                    <p className="text-sm whitespace-pre-wrap line-clamp-6">{rawText}</p>
                  </div>
                )}
              </div>
              {sourceType==='FILE' && files.length>0 && (
                <div className="space-y-2">
                  {files.map((file,i)=>{ const Icon=getFileIcon(file); const preview=previews[i]; return (
                    <div key={`${file.name}-${i}`} className="flex items-center gap-3 py-1.5">
                      <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md bg-muted relative">
                        {preview ? <Image src={preview} alt={file.name} fill unoptimized className="object-cover rounded-md" /> : <Icon size={16} className="text-muted-foreground" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
                      </div>
                    </div>
                  );})}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-border shrink-0 flex items-center justify-between">
          <div>{step>0 ? <Button variant="outline" onClick={()=>setStep(0)} leftIcon={<ChevronLeft size={15}/>}>{tCommon('back')}</Button> : <Button variant="outline" onClick={handleClose}>{tCommon('cancel')}</Button>}</div>
          <div>{step===0 ? <Button variant="primary" onClick={handleNext} rightIcon={<ChevronRight size={15}/>}>{tCommon('next')}</Button> : <Button variant="primary" onClick={handleSubmit} isLoading={isPending}>{isPending? t('importing'): t('importCatalog')}</Button>}</div>
        </div>
      </div>
    </div>
  );
}
