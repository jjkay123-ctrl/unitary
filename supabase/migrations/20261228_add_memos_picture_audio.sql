-- Add optional audio tracks to photo Memos.
alter table public.statuses add column if not exists audio_url text;

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'video/mp4',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/x-m4a'
]
where id = 'status';
