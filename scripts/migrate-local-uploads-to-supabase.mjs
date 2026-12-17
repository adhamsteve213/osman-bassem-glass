import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const supabaseUrl = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the process environment.')
}

const uploadDirectory = path.resolve(process.env.LEGACY_UPLOAD_DIR || 'server/uploads')
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const mediaTables = [
  { table: 'Product', column: 'imageUrl' },
  { table: 'AboutSection', column: 'imageUrl' },
  { table: 'SocialLink', column: 'logoUrl' },
]
const uploaded = new Map()
let migrated = 0

for (const { table, column } of mediaTables) {
  const { data: records, error: readError } = await supabase.from(table).select(`id,${column}`)
  if (readError) throw new Error(`Could not read ${table} image references: ${readError.message}`)

  for (const record of records || []) {
    const url = record[column]
    if (typeof url !== 'string' || !url.startsWith('/uploads/')) continue

    const filename = decodeURIComponent(url.slice('/uploads/'.length))
    if (!filename || path.basename(filename) !== filename) {
      throw new Error(`Invalid legacy upload path in ${table}.${column} for record ${record.id}.`)
    }

    let publicUrl = uploaded.get(filename)
    if (!publicUrl) {
      const filePath = path.resolve(uploadDirectory, filename)
      if (path.dirname(filePath) !== uploadDirectory) {
        throw new Error(`Legacy upload path escapes the upload directory: ${filename}`)
      }
      const file = await readFile(filePath)
      const extension = path.extname(filename).toLowerCase()
      const contentType = extension === '.png' ? 'image/png'
        : extension === '.webp' ? 'image/webp'
          : extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg'
            : null
      if (!contentType) throw new Error(`Unsupported image format in legacy upload: ${filename}`)

      const { error: uploadError } = await supabase.storage.from('store-media').upload(
        `legacy/${filename}`,
        file,
        { contentType, upsert: true },
      )
      if (uploadError) throw new Error(`Could not upload ${filename}: ${uploadError.message}`)
      publicUrl = supabase.storage.from('store-media').getPublicUrl(`legacy/${filename}`).data.publicUrl
      uploaded.set(filename, publicUrl)
    }

    const { error: updateError } = await supabase.from(table).update({
      [column]: publicUrl,
      updatedAt: new Date().toISOString(),
    }).eq('id', record.id)
    if (updateError) throw new Error(`Could not update ${table} record ${record.id}: ${updateError.message}`)
    migrated += 1
  }
}

console.info(`Migrated ${migrated} legacy image reference(s) using ${uploaded.size} uploaded file(s).`)
