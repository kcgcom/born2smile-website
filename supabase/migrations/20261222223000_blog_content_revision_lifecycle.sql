-- Extend blog_content_revisions lifecycle with superseded and discarded states.
-- Write this migration to Git separately from applying it to the operational DB.
BEGIN;

ALTER TABLE public.blog_content_revisions
  DROP CONSTRAINT IF EXISTS blog_content_revisions_status_check;

ALTER TABLE public.blog_content_revisions
  ADD CONSTRAINT blog_content_revisions_status_check
  CHECK (status IN ('draft', 'applied', 'superseded', 'discarded'));

ALTER TABLE public.blog_content_revisions
  ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS discarded_by TEXT,
  ADD COLUMN IF NOT EXISTS discarded_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.create_blog_content_revision(
  p_slug TEXT,
  p_base_revision UUID,
  p_candidate JSONB,
  p_reason TEXT,
  p_actor TEXT
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_post public.blog_posts%ROWTYPE;
  result public.blog_content_revisions%ROWTYPE;
BEGIN
  SELECT * INTO current_post FROM public.blog_posts WHERE slug = p_slug FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF current_post.revision <> p_base_revision THEN RETURN jsonb_build_object('status', 'conflict'); END IF;

  -- Mark earlier unapplied drafts for the same post revision as superseded so only the latest draft stays active.
  UPDATE public.blog_content_revisions
  SET status = 'superseded',
      superseded_at = clock_timestamp()
  WHERE slug = p_slug
    AND base_revision = p_base_revision
    AND status = 'draft';

  INSERT INTO public.blog_content_revisions(slug, base_revision, original, candidate, reason, created_by)
  VALUES (
    p_slug,
    p_base_revision,
    jsonb_build_object(
      'title', current_post.title,
      'subtitle', current_post.subtitle,
      'excerpt', current_post.excerpt,
      'category', current_post.category,
      'tags', current_post.tags,
      'blocks', current_post.content
    ),
    p_candidate,
    p_reason,
    p_actor
  )
  RETURNING * INTO result;

  RETURN jsonb_build_object('status', 'created', 'id', result.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_blog_content_revision(p_id UUID, p_actor TEXT, p_read_time TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  proposal public.blog_content_revisions%ROWTYPE;
  current_post public.blog_posts%ROWTYPE;
  next_revision UUID;
  today_kst TEXT := to_char(clock_timestamp() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD');
BEGIN
  SELECT * INTO proposal FROM public.blog_content_revisions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF proposal.status = 'applied' THEN RETURN jsonb_build_object('status', 'already_applied'); END IF;
  IF proposal.status <> 'draft' THEN RETURN jsonb_build_object('status', 'already_closed'); END IF;

  SELECT * INTO current_post FROM public.blog_posts WHERE slug = proposal.slug FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF current_post.revision <> proposal.base_revision THEN RETURN jsonb_build_object('status', 'conflict'); END IF;

  UPDATE public.blog_posts SET
    title = proposal.candidate->>'title',
    subtitle = proposal.candidate->>'subtitle',
    excerpt = proposal.candidate->>'excerpt',
    category = proposal.candidate->>'category',
    tags = ARRAY(SELECT jsonb_array_elements_text(proposal.candidate->'tags')),
    content = proposal.candidate->'blocks',
    read_time = p_read_time,
    date_modified = CASE WHEN current_post.published AND current_post.date <= today_kst
      THEN CASE WHEN current_post.date < today_kst THEN today_kst ELSE NULL END ELSE current_post.date_modified END,
    updated_at = clock_timestamp(),
    updated_by = p_actor
  WHERE slug = proposal.slug RETURNING revision INTO next_revision;

  -- The same transaction records application and supersedes any remaining stale drafts for this slug.
  UPDATE public.blog_content_revisions
  SET status = 'applied',
      applied_by = p_actor,
      applied_at = clock_timestamp(),
      applied_revision = next_revision
  WHERE id = p_id;

  UPDATE public.blog_content_revisions
  SET status = 'superseded',
      superseded_at = clock_timestamp()
  WHERE slug = proposal.slug
    AND id <> p_id
    AND status = 'draft';

  RETURN jsonb_build_object(
    'status', 'applied',
    'slug', proposal.slug,
    'revision', next_revision,
    'category', proposal.candidate->>'category',
    'previousCategory', current_post.category,
    'published', current_post.published,
    'date', current_post.date
  );
END;
$$;

CREATE FUNCTION public.discard_blog_content_revision(p_id UUID, p_actor TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  proposal public.blog_content_revisions%ROWTYPE;
BEGIN
  SELECT * INTO proposal FROM public.blog_content_revisions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF proposal.status = 'applied' THEN RETURN jsonb_build_object('status', 'already_applied'); END IF;
  IF proposal.status <> 'draft' THEN RETURN jsonb_build_object('status', 'already_closed'); END IF;

  UPDATE public.blog_content_revisions
  SET status = 'discarded',
      discarded_by = p_actor,
      discarded_at = clock_timestamp()
  WHERE id = p_id;

  RETURN jsonb_build_object('status', 'discarded', 'id', proposal.id, 'slug', proposal.slug);
END;
$$;

REVOKE ALL ON FUNCTION public.discard_blog_content_revision(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.discard_blog_content_revision(UUID, TEXT) TO service_role;

COMMIT;
