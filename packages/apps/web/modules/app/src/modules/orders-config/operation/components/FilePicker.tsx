import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { observer } from "mobx-react-lite";
import {
  CloudArrowUpIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  PhotoIcon,
  PlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import type { CatalogStore } from "../stores/CatalogStore";
import { CatalogImage } from "./CatalogImage";

export interface FilePickerProps {
  open: boolean;
  singleSelect?: boolean;
  store: CatalogStore;
  onClose: () => void;
  onSelect: (images: string[]) => void;
}

export const FilePicker: React.FC<FilePickerProps> = observer(
  ({ open, singleSelect = false, store, onClose, onSelect }) => {
    const folderList = store.folders;
    const fileList = store.fileLibrary;
    const [activeFolder, setActiveFolder] = useState<string | null>(
      folderList[0] ?? null,
    );
    const [search, setSearch] = useState("");
    const [creatingFolder, setCreatingFolder] = useState(false);
    const [folderName, setFolderName] = useState("");
    const [fileError, setFileError] = useState("");
    const [selection, setSelection] = useState<string[]>([]);

    const folderInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const folderListRef = useRef<string[]>(folderList);
    folderListRef.current = folderList;

    useEffect(() => {
      if (open) {
        const currentFolders = folderListRef.current;
        setActiveFolder((prev) =>
          prev && currentFolders.includes(prev) ? prev : (currentFolders[0] ?? null),
        );
        setSelection([]);
        setFileError("");
        setSearch("");
        setCreatingFolder(false);
        setFolderName("");
      }
    }, [open]);

    useEffect(() => {
      if (!open) return;
      if (!activeFolder && folderList.length > 0) {
        setActiveFolder(folderList[0]);
      }
    }, [open, activeFolder, folderList]);

    useEffect(() => {
      if (creatingFolder) folderInputRef.current?.focus();
    }, [creatingFolder]);

    const visibleFolders = useMemo(() => {
      const q = search.trim().toLowerCase();
      return folderList.filter((folder) => !q || folder.toLowerCase().includes(q));
    }, [search, folderList]);

    const folderFiles = useMemo(() => {
      if (!activeFolder) return [];
      return fileList.filter((entry) => entry.folder === activeFolder);
    }, [activeFolder, fileList]);

    const countInFolder = (folder: string) =>
      fileList.filter((entry) => entry.folder === folder).length;

    const createFolder = async () => {
      const name = folderName.trim();
      if (!store.canEdit) return;
      setCreatingFolder(false);
      if (!name) return;
      setFileError("");
      const existing = folderList.find(folder => folder.toLowerCase() === name.toLowerCase());
      if (!existing && !await store.addFolder(name)) return;
      setActiveFolder(existing ?? name);
      setSelection([]);
      setSearch("");
      setFolderName("");
    };

    const loadImages = async (pickedFiles: File[]) => {
      if (!activeFolder || !store.canEdit) return;
      setFileError("");
      if (pickedFiles.some(file =>
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024 || !file.size
      )) {
        setFileError("Elige imágenes PNG, JPG o WebP de hasta 2 MB cada una.");
        return;
      }
      for (const file of pickedFiles) {
        if (!await store.addFile(file, activeFolder)) break;
      }
    };

    const remove = async (id: string, url: string) => {
      if (!window.confirm("¿Eliminar esta imagen de la biblioteca?")) return;
      if (await store.deleteFile(id)) setSelection(prev => prev.filter(value => value !== url));
    };

    const toggleSelection = (url: string) => {
      setSelection((prev) => {
        if (singleSelect) return prev[0] === url ? [] : [url];
        return prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url];
      });
    };

    if (!open) return null;

    return createPortal(
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 font-sans">
        <div className="flex h-[600px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-900">
          {store.saving && <p role="status" className="px-5 py-2 text-xs">Guardando en la biblioteca…</p>}
          {(fileError || store.alertBanner?.tone === "error") && (
            <p
              className="border-b border-red-100 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
              role="alert"
            >
              {fileError || store.alertBanner?.message}
            </p>
          )}
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5 dark:border-gray-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-[#212121] dark:bg-gray-800 dark:text-white">
                <PhotoIcon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <h2 className="text-[16px] font-bold text-[#212121] dark:text-white">
                Administrador de archivos
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 cursor-pointer dark:hover:bg-white/5 dark:hover:text-gray-200"
            >
              <XMarkIcon className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 p-5 sm:grid-cols-[260px_1fr]">
            <div className="flex min-h-0 flex-col">
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(true);
                  setFolderName("");
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#212121] text-[13px] font-bold text-white transition-colors hover:bg-black cursor-pointer dark:bg-white dark:text-[#212121] dark:hover:bg-gray-200"
              >
                <PlusIcon className="h-4 w-4" aria-hidden="true" />
                Nueva Carpeta
              </button>

              {creatingFolder && (
                <input
                  ref={folderInputRef}
                  maxLength={80}
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") createFolder();
                    if (e.key === "Escape") setCreatingFolder(false);
                  }}
                  onBlur={createFolder}
                  placeholder="Nombre de la carpeta"
                  aria-label="Nombre de la carpeta"
                  className="mt-2 h-9 w-full rounded-lg border border-[#FF3F1A] px-3 text-[13px] outline-none focus:ring-1 focus:ring-[#FF3F1A]/30 dark:bg-gray-900 dark:text-white"
                />
              )}

              <div className="relative mt-2">
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar..."
                  aria-label="Buscar carpeta"
                  className="h-9 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-[13px] outline-none transition-colors placeholder:text-gray-400 focus:border-[#FF3F1A] dark:border-gray-800 dark:bg-gray-900 dark:text-white"
                />
              </div>

              <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
                <div className="flex items-center justify-between border-b border-gray-200 bg-[#ECECEC]/60 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-white/[0.04] dark:text-gray-400">
                  <span>Nombre</span>
                  <span>({visibleFolders.length})</span>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {visibleFolders.length === 0 ? (
                    <p className="px-3 py-6 text-center text-[12px] font-normal text-gray-400">
                      No hay carpetas todavía. Crea una con «Nueva Carpeta».
                    </p>
                  ) : (
                    visibleFolders.map((folder) => {
                      const enabled = folder === activeFolder;
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => {
                            setActiveFolder(folder);
                            setSelection([]);
                          }}
                          className={
                            enabled
                              ? "flex w-full items-center gap-2 border-l-2 border-[#FF3F1A] bg-[#FF3F1A]/5 px-3 py-2 text-left text-[13px] font-bold text-[#212121] cursor-pointer dark:text-white"
                              : "flex w-full items-center gap-2 border-l-2 border-transparent px-3 py-2 text-left text-[13px] font-normal text-gray-600 transition-colors hover:bg-gray-50 cursor-pointer dark:text-gray-300 dark:hover:bg-white/5"
                          }
                        >
                          <FolderIcon
                            className="h-4 w-4 shrink-0 text-gray-400"
                            aria-hidden="true"
                          />
                          <span className="truncate">{folder}</span>
                          <span className="ml-auto text-[11px] text-gray-400">
                            {countInFolder(folder)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-gray-300 px-4 py-3.5 sm:flex-row sm:items-center dark:border-gray-700">
                <div className="flex items-center gap-3">
                  <CloudArrowUpIcon
                    className="h-6 w-6 shrink-0 text-gray-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[13px] font-bold text-[#212121] dark:text-white">
                      Selecciona las imágenes para subir a tu catálogo
                    </p>
                    <p className="mt-0.5 text-[11px] font-normal text-gray-500 dark:text-gray-400">
                      PNG, JPG o WebP de hasta 2 MB por imagen.
                    </p>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple={!singleSelect}
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    if (picked.length) void loadImages(picked);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!activeFolder || !store.canEdit}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#212121] px-3.5 text-[12px] font-bold text-white transition-colors hover:bg-black cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-[#212121] dark:hover:bg-gray-200"
                >
                  <PlusIcon className="h-4 w-4" aria-hidden="true" />
                  Cargar Imagen
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-gray-200 p-3 dark:border-gray-800">
                {!activeFolder ? (
                  <p className="py-10 text-center text-[12px] text-gray-400">
                    Crea una carpeta para empezar a cargar imágenes.
                  </p>
                ) : folderFiles.length === 0 ? (
                  <p className="py-10 text-center text-[12px] text-gray-400">
                    Esta carpeta está vacía.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {folderFiles.map((entry) => {
                      const chosen = selection.includes(entry.url);
                      return (
                        <div key={entry.id} className="relative">
                          <button
                            disabled={!store.canEdit}
                            type="button"
                            onClick={() => toggleSelection(entry.url)}
                            aria-pressed={chosen}
                            title={entry.name}
                            className={
                              chosen
                                ? "relative w-full aspect-square overflow-hidden rounded-lg ring-2 ring-[#FF3F1A] ring-offset-1 cursor-pointer"
                                : "relative w-full aspect-square overflow-hidden rounded-lg ring-1 ring-gray-200 transition-shadow hover:ring-gray-300 cursor-pointer dark:ring-gray-700"
                            }
                          >
                            <CatalogImage store={store}
                              src={entry.url}
                              alt={entry.name}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <button type="button" aria-label={"Eliminar " + entry.name} disabled={!store.canEdit}
                            className="absolute right-1 top-1 rounded bg-white/90 p-1 text-error-600"
                            onClick={() => void remove(entry.id, entry.url)}>
                            <XMarkIcon className="size-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg bg-gray-100 px-4 text-[13px] font-bold text-gray-600 transition-colors hover:bg-gray-200 cursor-pointer dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onSelect(selection)}
              disabled={selection.length === 0 || !store.canEdit}
              className="h-9 rounded-lg bg-[#212121] px-4 text-[13px] font-bold text-white transition-colors hover:bg-black cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-[#212121] dark:hover:bg-gray-200"
            >
              Seleccionar
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  },
);

export default FilePicker;
