import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  listAll,
} from 'firebase/storage'
import { collection, getDocs } from 'firebase/firestore'
import { storage, db, auth } from './config'

export interface UploadReturn {
  path: string
  url: string
}

/**
 * Upload a file to Firebase Storage under a given path.
 * Returns the storage path and a public download URL.
 */
export async function uploadStorageFile(
  folderPath: string,
  fileName: string,
  file: File,
): Promise<UploadReturn> {
  if (!auth.currentUser) {
    throw new Error('Debes iniciar sesión para subir archivos.')
  }
  const fullPath = `${folderPath}/${fileName}`.replace(/\/+/g, '/')
  console.log('[storage] uploading', { path: fullPath, user: auth.currentUser.uid, size: file.size })
  const storageRef = ref(storage, fullPath)
  try {
    await uploadBytes(storageRef, file)
    const url = await getDownloadURL(storageRef)
    return { path: fullPath, url }
  } catch (err) {
    console.error('[storage] upload failed', err)
    throw new Error(err instanceof Error ? err.message : 'Error al subir archivo a Firebase Storage')
  }
}

/**
 * Get a fresh download URL for a storage path.
 */
export async function getStorageUrl(path: string): Promise<string> {
  const storageRef = ref(storage, path)
  return getDownloadURL(storageRef)
}

/**
 * Delete a file from Firebase Storage.
 */
export async function deleteStorageFile(path: string): Promise<void> {
  const storageRef = ref(storage, path)
  await deleteObject(storageRef)
}

/**
 * List files under a storage path (one level deep).
 */
export async function listStorageFiles(
  folderPath: string,
): Promise<Array<{ name: string; path: string; url: string }>> {
  const folderRef = ref(storage, folderPath)
  const res = await listAll(folderRef)
  const items = await Promise.all(
    res.items.map(async (item) => ({
      name: item.name,
      path: item.fullPath,
      url: await getDownloadURL(item),
    })),
  )
  return items
}

/**
 * Quick smoke test: try to list the root of the bucket.
 */
export async function testStorageConnection(): Promise<{ ok: boolean }> {
  const rootRef = ref(storage, 'backups')
  await listAll(rootRef)
  return { ok: true }
}

/**
 * Exporta TODO Firestore a un JSON en Firebase Storage y devuelve el archivo
 * para que el llamador también lo descargue a la PC. Doble respaldo:
 * nube (Storage, ya configurado) + copia local.
 *
 * Incluye la subcolección `entries` de cada ficha médica — sin ella el backup
 * no serviría para restaurar el historial clínico (ni como red de seguridad
 * de la migración MSP).
 */
export async function exportBackupToStorage(): Promise<{ ok: boolean; date: string; file: File }> {
  const collections = [
    'users',
    'patients',
    'professionals',
    'payments',
    'visits',
    'medicalAuths',
    'medications',
    'medicationMovements',
    'medicalRecords',
    'tasks',
    'settings',
    'activityLog',
  ]
  const snapshot: Record<string, unknown> = {}
  for (const name of collections) {
    const snap = await getDocs(collection(db, name))
    snapshot[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  }

  // Subcolección: entradas clínicas por ficha (medicalRecords/{id}/entries).
  const records = (snapshot.medicalRecords as Array<{ id: string }>) ?? []
  const entriesByRecord: Record<string, unknown[]> = {}
  for (const rec of records) {
    const snap = await getDocs(collection(db, 'medicalRecords', rec.id, 'entries'))
    entriesByRecord[rec.id] = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  }
  snapshot.medicalRecordEntries = entriesByRecord

  const dateStr = new Date().toISOString().slice(0, 10)
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
  const file = new File([blob], `backup-centro-aa-${dateStr}.json`, { type: 'application/json' })
  await uploadStorageFile(`backups/firestore/${dateStr}`, 'firestore-export.json', file)
  return { ok: true, date: dateStr, file }
}
