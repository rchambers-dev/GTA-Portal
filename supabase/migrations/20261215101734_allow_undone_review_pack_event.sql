-- allow_undone_review_pack_event
-- Applied to Supabase project cjtgjxgghfiskqnuttzd on 15 Dec 2026 via apply_migration.
-- Live version recorded in supabase_migrations.schema_migrations: 20261215101734
-- Approved by Reiss Chambers, 15 Dec 2026 10:16 UK time ("yes please").
-- Lets "Undo received" (undo_paper_review_return) record an 'undone' review_pack_events row.
-- Keeps every previously allowed event_type and adds 'undone'. Nothing else changes.

alter table public.review_pack_events drop constraint review_pack_events_type_valid;
alter table public.review_pack_events add constraint review_pack_events_type_valid check (event_type = any (array['created'::text, 'released'::text, 'draft_saved'::text, 'submitted'::text, 'recalled'::text, 'booked'::text, 'booking_cleared'::text, 'reviewed'::text, 'completed'::text, 'held'::text, 'hold_released'::text, 'signature_recorded'::text, 'undone'::text]));
