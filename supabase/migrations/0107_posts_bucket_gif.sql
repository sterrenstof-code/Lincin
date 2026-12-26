-- 0107 — gif en avif terug in de posts-bucket (dec 2026).
--
-- 0046 liet gifs toe, 0055 zette de lijst opnieuw en vergat ze. Sindsdien
-- weigerde de bucket elke gif als reactie (de reacties delen deze bucket,
-- zie lib/api/entity-comments.ts): de reactie bleef op "mislukt" staan, en
-- opnieuw proberen hielp niet. Bijdragen kregen het nu ook: de upload
-- leest het type uit de bytes (sniffImageType) in plaats van alles "jpeg"
-- te noemen. Avif mee, om dezelfde reden.
update storage.buckets
set allowed_mime_types = array[
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif',
    'video/mp4', 'video/quicktime', 'video/webm'
  ]
where id = 'posts';
