
-- Create storage bucket for menu item images
INSERT INTO storage.buckets (id, name, public) VALUES ('menu-images', 'menu-images', true);

-- Allow anyone to view menu images
CREATE POLICY "Menu images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'menu-images');

-- Allow anyone to upload menu images (anonymous users with anon key)
CREATE POLICY "Anyone can upload menu images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'menu-images');

-- Allow anyone to update menu images
CREATE POLICY "Anyone can update menu images"
ON storage.objects FOR UPDATE
USING (bucket_id = 'menu-images');

-- Allow anyone to delete menu images
CREATE POLICY "Anyone can delete menu images"
ON storage.objects FOR DELETE
USING (bucket_id = 'menu-images');
