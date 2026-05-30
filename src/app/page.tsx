"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface FileItem {
  key: string;
  size: number;
  lastModified: string;
}

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatDate(iso: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fileName(key: string) {
  const parts = key.split("/");
  return parts[parts.length - 1];
}

function folderName(prefix: string) {
  const parts = prefix.replace(/\/$/, "").split("/");
  return parts[parts.length - 1];
}

function isVideo(key: string) {
  return /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(key);
}

function isAudio(key: string) {
  return /\.(mp3|wav|ogg|aac|m4a|flac|wma)$/i.test(key);
}

function isImage(key: string) {
  return /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)$/i.test(key);
}

function isPdf(key: string) {
  return /\.pdf$/i.test(key);
}

function isArchive(key: string) {
  return /\.(zip|rar|7z|tar|gz|bz2)$/i.test(key);
}

export default function Home() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [prefix, setPrefix] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>(
    {},
  );
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{
    key: string;
    isFolder: boolean;
  } | null>(null);
  const [imageModal, setImageModal] = useState<{
    key: string;
    url: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchFiles = useCallback(async () => {
    const res = await fetch(`/api/files?prefix=${encodeURIComponent(prefix)}`);
    const data = await res.json();
    setFiles(data.files);
    setFolders(data.folders);
  }, [prefix]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  async function uploadFile(file: File) {
    const key = prefix + file.name;
    setUploadProgress((prev) => ({ ...prev, [file.name]: 0 }));

    const res = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: key, contentType: file.type }),
    });
    const { url } = await res.json();

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable) {
          const pct = Math.round((e.loaded / e.total) * 100);
          setUploadProgress((prev) => ({ ...prev, [file.name]: pct }));
        }
      });
      xhr.addEventListener("load", () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload failed: ${xhr.status}`));
      });
      xhr.addEventListener("error", () => reject(new Error("Upload failed")));
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", file.type);
      xhr.send(file);
    });

    setUploadProgress((prev) => {
      const next = { ...prev };
      delete next[file.name];
      return next;
    });
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      await Promise.all(Array.from(fileList).map(uploadFile));
      await fetchFiles();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(key: string) {
    const res = await fetch(
      `/api/files/download?key=${encodeURIComponent(key)}`,
    );
    const { url } = await res.json();
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName(key);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async function handlePreview(key: string) {
    const res = await fetch(
      `/api/files/download?key=${encodeURIComponent(key)}&preview=1`,
    );
    const { url } = await res.json();
    setImageModal({ key, url });
  }

  async function handleDelete() {
    if (!deleteConfirm) return;
    const body = deleteConfirm.isFolder
      ? { folder: deleteConfirm.key }
      : { key: deleteConfirm.key };
    await fetch("/api/files", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setDeleteConfirm(null);
    await fetchFiles();
  }

  async function createFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    const folderKey = prefix + name + "/.keep";
    const res = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: folderKey,
        contentType: "application/octet-stream",
      }),
    });
    const { url } = await res.json();
    await fetch(url, { method: "PUT", body: new Blob([]) });
    setNewFolderName("");
    setShowNewFolder(false);
    await fetchFiles();
  }

  // Breadcrumb segments
  const breadcrumbs = prefix
    .split("/")
    .filter(Boolean)
    .map((seg, i, arr) => ({
      name: seg,
      prefix: arr.slice(0, i + 1).join("/") + "/",
    }));

  return (
    <main className="px-2 py-4 md:mx-auto md:px-4 md:py-8 md:min-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 md:mb-6">
        <h1 className="text-2xl font-bold">1701 Investment Club</h1>
        <div className="flex items-center gap-2">
          <div className="hidden md:flex gap-2">
            <button
              onClick={() => setShowNewFolder(true)}
              className="px-4 py-2 text-sm border rounded-md hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-900 transition-colors"
            >
              New Folder
            </button>
            <label className="inline-flex items-center cursor-pointer bg-foreground text-background px-4 py-2 rounded-md text-sm font-medium hover:opacity-90 transition-opacity">
              Upload File
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept="*/*"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
          </div>
          <a
            href="https://aaronwilliamslab.cloudflareaccess.com/cdn-cgi/access/logout"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = `https://aaronwilliamslab.cloudflareaccess.com/cdn-cgi/access/logout?returnTo=${encodeURIComponent(
                window.location.origin,
              )}`;
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border rounded-md hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-900 transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
            <span className="hidden sm:inline">Log out</span>
          </a>
        </div>
      </div>

      {/* Mobile buttons */}
      <div className="flex gap-2 mb-4 md:hidden">
        <button
          onClick={() => setShowNewFolder(true)}
          className="flex-1 px-4 py-2 text-sm border rounded-md hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-900 transition-colors"
        >
          New Folder
        </button>
        <label className="flex-1 inline-flex items-center justify-center cursor-pointer bg-foreground text-background px-4 py-2 rounded-md text-sm font-medium hover:opacity-90 transition-opacity">
          Upload File
          <input
            type="file"
            multiple
            className="hidden"
            accept="*/*"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>
      </div>

      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-sm mb-4 text-gray-500 overflow-x-auto">
        <button
          onClick={() => setPrefix("")}
          className="hover:text-foreground transition-colors shrink-0"
        >
          Home
        </button>
        {breadcrumbs.map((crumb) => (
          <span key={crumb.prefix} className="flex items-center gap-1 shrink-0">
            <span>/</span>
            <button
              onClick={() => setPrefix(crumb.prefix)}
              className="hover:text-foreground transition-colors"
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </nav>

      {/* New folder input */}
      {showNewFolder && (
        <div className="flex items-center gap-2 mb-4">
          <input
            autoFocus
            type="text"
            placeholder="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createFolder()}
            className="border rounded-md px-3 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900 outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={createFolder}
            className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-md hover:bg-blue-600"
          >
            Create
          </button>
          <button
            onClick={() => {
              setShowNewFolder(false);
              setNewFolderName("");
            }}
            className="px-3 py-1.5 text-sm text-gray-500 hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Drop zone overlay */}
      <div
        className={`relative border rounded-lg dark:border-gray-800 overflow-hidden ${
          dragOver ? "ring-2 ring-blue-500" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        {dragOver && (
          <div className="absolute inset-0 bg-blue-50/80 dark:bg-blue-950/80 z-10 flex items-center justify-center">
            <p className="text-blue-500 text-lg font-medium">
              Drop files to upload
            </p>
          </div>
        )}

        {/* Upload progress */}
        {Object.keys(uploadProgress).length > 0 && (
          <div className="px-4 py-3 border-b dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
            {Object.entries(uploadProgress).map(([name, pct]) => (
              <div key={name} className="mb-2 last:mb-0">
                <div className="flex justify-between text-xs mb-1">
                  <span className="truncate mr-4">{name}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-red-500 text-sm px-4 py-2">{error}</p>}

        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-900 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium w-24 hidden md:table-cell">
                Size
              </th>
              <th className="px-4 py-3 font-medium w-44 hidden md:table-cell">
                Modified
              </th>
              <th className="px-4 py-3 font-medium text-right w-36">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-gray-800">
            {/* Back row */}
            {prefix && (
              <tr
                className="hover:bg-gray-50 dark:hover:bg-gray-900/50 cursor-pointer"
                onClick={() => {
                  const parts = prefix.replace(/\/$/, "").split("/");
                  parts.pop();
                  setPrefix(parts.length ? parts.join("/") + "/" : "");
                }}
              >
                <td className="px-4 py-3 flex items-center gap-2">
                  <svg
                    className="w-4 h-4 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 19l-7-7 7-7"
                    />
                  </svg>
                  <span className="text-gray-500">..</span>
                </td>
                <td className="hidden md:table-cell"></td>
                <td className="hidden md:table-cell"></td>
                <td></td>
              </tr>
            )}

            {/* Folders */}
            {folders.map((folder) => (
              <tr
                key={folder}
                className="hover:bg-gray-50 dark:hover:bg-gray-900/50 cursor-pointer"
                onClick={() => setPrefix(folder)}
              >
                <td className="px-4 py-3 flex items-center gap-2">
                  <svg
                    className="w-4 h-4 text-yellow-500"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                  </svg>
                  {folderName(folder)}
                </td>
                <td className="px-4 py-3 text-gray-400 hidden md:table-cell">
                  --
                </td>
                <td className="px-4 py-3 text-gray-400 hidden md:table-cell">
                  --
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteConfirm({ key: folder, isFolder: true });
                    }}
                    className="text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}

            {/* Files */}
            {files.map((file) => (
              <tr
                key={file.key}
                className="hover:bg-gray-50 dark:hover:bg-gray-900/50"
              >
                <td className="px-4 py-3 max-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {isVideo(file.key) ? (
                      <svg
                        className="w-4 h-4 text-purple-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M6.3 2.84A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.27l9.344-5.891a1.5 1.5 0 000-2.538L6.3 2.84z" />
                      </svg>
                    ) : isAudio(file.key) ? (
                      <svg
                        className="w-4 h-4 text-green-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M18 3.172a1 1 0 00-1.197-.98l-10 2A1 1 0 006 5.172V13.5a2.5 2.5 0 102 2.5V8.192l8-1.6V11.5a2.5 2.5 0 102 2.5V3.172z" />
                      </svg>
                    ) : isImage(file.key) ? (
                      <svg
                        className="w-4 h-4 text-blue-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M1 5.25A2.25 2.25 0 013.25 3h13.5A2.25 2.25 0 0119 5.25v9.5A2.25 2.25 0 0116.75 17H3.25A2.25 2.25 0 011 14.75v-9.5zm1.5 5.81v3.69c0 .414.336.75.75.75h13.5a.75.75 0 00.75-.75v-2.69l-2.22-2.219a.75.75 0 00-1.06 0l-1.91 1.909-4.97-4.969a.75.75 0 00-1.06 0L2.5 11.06zM12.75 7a1.25 1.25 0 100 2.5 1.25 1.25 0 000-2.5z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : isPdf(file.key) ? (
                      <svg
                        className="w-4 h-4 text-red-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : isArchive(file.key) ? (
                      <svg
                        className="w-4 h-4 text-amber-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                      </svg>
                    ) : (
                      <svg
                        className="w-4 h-4 text-gray-400 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                    {isImage(file.key) ? (
                      <button
                        onClick={() => handlePreview(file.key)}
                        className="truncate hover:text-blue-500 transition-colors text-left"
                      >
                        {fileName(file.key)}
                      </button>
                    ) : (
                      <span className="truncate">{fileName(file.key)}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-gray-500 hidden md:table-cell">
                  {formatBytes(file.size)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-gray-500 hidden md:table-cell">
                  {formatDate(file.lastModified)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => handleDownload(file.key)}
                    className="text-blue-500 hover:underline mr-3"
                  >
                    Download
                  </button>
                  <button
                    onClick={() =>
                      setDeleteConfirm({ key: file.key, isFolder: false })
                    }
                    className="text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}

            {folders.length === 0 && files.length === 0 && !prefix && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-12 text-center text-gray-400"
                >
                  No files yet. Upload or drag & drop files to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Image preview modal */}
      {imageModal && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          onClick={() => setImageModal(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b dark:border-gray-800">
              <h2 className="font-medium truncate mr-4">
                {fileName(imageModal.key)}
              </h2>
              <button
                onClick={() => setImageModal(null)}
                className="text-gray-400 hover:text-foreground p-1"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <div className="p-4 flex items-center justify-center overflow-auto max-h-[calc(90vh-60px)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageModal.url}
                alt={fileName(imageModal.key)}
                className="max-w-full max-h-[calc(90vh-100px)] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          onClick={() => setDeleteConfirm(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-xl max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 pt-6 pb-2">
              <h2 className="text-lg font-medium mb-2">
                Delete {deleteConfirm.isFolder ? "folder" : "file"}
              </h2>
              <p className="text-gray-500 text-sm">
                Are you sure you want to delete{" "}
                <span className="font-medium text-foreground">
                  {deleteConfirm.isFolder
                    ? folderName(deleteConfirm.key)
                    : fileName(deleteConfirm.key)}
                </span>
                {deleteConfirm.isFolder ? " and all its contents" : ""}? This
                cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm rounded-md border dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 text-sm rounded-md bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
