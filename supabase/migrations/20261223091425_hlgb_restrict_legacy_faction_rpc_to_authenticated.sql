-- Business RPCs must not be executable before authentication.
-- Preserve authenticated and backend service access; keep internal guards unchanged.
SET LOCAL lock_timeout = '5s';

GRANT EXECUTE ON FUNCTION public.hlgb_finalize_faction_delivery_invoice_v9140(text, text, text, text, numeric, numeric, date, date, text, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hlgb_finalize_faction_delivery_invoice_v9140(text, text, text, text, numeric, numeric, date, date, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_to_note_queue_v9223(text, numeric, date, text, text, text, numeric, boolean, boolean, text, date, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_to_note_queue_v9223(text, numeric, date, text, text, text, numeric, boolean, boolean, text, date, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9135(text, numeric, date, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9135(text, numeric, date, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9140(text, numeric, date, text, text, text, text, text, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9140(text, numeric, date, text, text, text, text, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9140(text, numeric, date, text, text, text, numeric, boolean, boolean, text, date, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hlgb_register_faction_delivery_v9140(text, numeric, date, text, text, text, numeric, boolean, boolean, text, date, text) FROM PUBLIC, anon;
