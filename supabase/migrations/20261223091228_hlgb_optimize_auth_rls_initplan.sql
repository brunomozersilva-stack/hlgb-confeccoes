-- Avoid repeated evaluation of stable authentication functions for every row.
-- Existing roles, permission predicates and business records remain unchanged.
SET LOCAL lock_timeout = '5s';

ALTER POLICY "return_notes_create" ON "public"."hlgb_faction_return_notes"
  WITH CHECK ((((SELECT auth.uid()) IS NOT NULL) AND (created_by = (SELECT auth.uid())) AND hlgb_pode_escrever_modulo('factions'::text)));

ALTER POLICY "return_notes_read" ON "public"."hlgb_faction_return_notes"
  USING ((((SELECT auth.uid()) IS NOT NULL) AND (hlgb_pode_ler_modulo('factions'::text) OR hlgb_pode_ler_modulo('routePlans'::text))));

ALTER POLICY "return_notes_transition" ON "public"."hlgb_faction_return_notes"
  USING ((((SELECT auth.uid()) IS NOT NULL) AND hlgb_pode_escrever_modulo('factions'::text)))
  WITH CHECK ((((SELECT auth.uid()) IS NOT NULL) AND hlgb_pode_escrever_modulo('factions'::text)));

ALTER POLICY "hlgb_access_delete_owner" ON "public"."hlgb_user_access"
  USING ((lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'bruno.mozer.silva@gmail.com'::text));

ALTER POLICY "hlgb_access_insert_owner" ON "public"."hlgb_user_access"
  WITH CHECK ((lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'bruno.mozer.silva@gmail.com'::text));

ALTER POLICY "hlgb_access_select" ON "public"."hlgb_user_access"
  USING (((auth_id = (SELECT auth.uid())) OR (lower(email) = lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text))) OR (lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'bruno.mozer.silva@gmail.com'::text)));

ALTER POLICY "hlgb_access_update_owner" ON "public"."hlgb_user_access"
  USING ((lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'bruno.mozer.silva@gmail.com'::text))
  WITH CHECK ((lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'bruno.mozer.silva@gmail.com'::text));
