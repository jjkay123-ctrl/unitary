-- Keep the Memos bucket private and allow common original video formats
-- for the <=16 MB fallback when WebAssembly encoding is unavailable.
update storage.buckets
set public = false,
    file_size_limit = 16777216,
    allowed_mime_types = array['image/jpeg','video/mp4','video/webm','video/quicktime','video/x-m4v','video/3gpp']
where id = 'status';
