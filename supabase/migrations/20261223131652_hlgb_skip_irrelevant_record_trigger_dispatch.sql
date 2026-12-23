-- Dispatch existing guards only for records that can enter their business logic.
-- Existing names, order, events, functions and inner checks remain unchanged.
-- No records are modified or deleted by this migration.
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE TRIGGER hlgb_anti_stale_hub_v9242_trg BEFORE UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'hubFinanceEntries' AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_protect_hub_finance_from_stale_replays_v9242();

CREATE OR REPLACE TRIGGER hlgb_block_children_of_deleted_order_v9246_trg BEFORE INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module IN ('capacityAssignments','materialChecklists','noteQueue') AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_block_children_of_deleted_order_v9246();

CREATE OR REPLACE TRIGGER hlgb_cleanup_deleted_order_dependents_v9246_trg AFTER INSERT OR UPDATE OF deleted_at ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'orders' AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION public.hlgb_cleanup_deleted_order_dependents_v9246();

CREATE OR REPLACE TRIGGER hlgb_cleanup_pending_cut_after_finalize_trg AFTER INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'cuts' AND NEW.deleted_at IS NULL AND lower(trim(coalesce(NEW.data->>'status',''))) = 'finalizado') EXECUTE FUNCTION public.hlgb_cleanup_pending_cut_after_finalize();

CREATE OR REPLACE TRIGGER hlgb_guard_free_production_location_v9430_trg BEFORE INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'production' AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_guard_free_production_location_v9430();

CREATE OR REPLACE TRIGGER hlgb_guard_paid_employee_advance_delete_v9309 BEFORE UPDATE ON public.hlgb_records FOR EACH ROW WHEN (OLD.module = 'employeeAdvances' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION public.hlgb_guard_paid_employee_advance_delete_v9309();

CREATE OR REPLACE TRIGGER hlgb_guard_production_planned_zero_from_legacy_cut_sync BEFORE UPDATE ON public.hlgb_records FOR EACH ROW WHEN (OLD.module = 'production' AND NEW.module = 'production' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_guard_production_planned_zero_from_legacy_cut_sync();

CREATE OR REPLACE TRIGGER hlgb_preserve_order_projection_fields_v9430_trg BEFORE UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module IN ('orders','production') AND OLD.module = NEW.module AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_preserve_order_projection_fields_v9430();

CREATE OR REPLACE TRIGGER hlgb_prevent_duplicate_auto_cut_trg BEFORE INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'cuts' AND NEW.deleted_at IS NULL AND coalesce(NEW.data->>'autoOrderCutV9203','false') = 'true') EXECUTE FUNCTION public.hlgb_prevent_duplicate_auto_cut();

CREATE OR REPLACE TRIGGER hlgb_protect_production_from_cut_v9246_trg BEFORE INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'production' AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_protect_production_from_cut_v9246();

CREATE OR REPLACE TRIGGER hlgb_protect_projection_note_delete_trg BEFORE UPDATE OF deleted_at ON public.hlgb_records FOR EACH ROW WHEN (NEW.module IN ('projectionInvoices','finance') AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION public.hlgb_protect_projection_note_delete();

CREATE OR REPLACE TRIGGER hlgb_reconcile_free_production_from_cut_v9246_trg AFTER INSERT OR UPDATE OF data, deleted_at ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'production') EXECUTE FUNCTION public.hlgb_reconcile_free_production_from_cut_v9246();

CREATE OR REPLACE TRIGGER hlgb_sync_cut_adjusted_grade_v9243_trg BEFORE INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module = 'cuts' AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_sync_cut_adjusted_grade_v9243();

CREATE OR REPLACE TRIGGER hlgb_sync_location_after_assignment_v9430_trg AFTER INSERT OR UPDATE ON public.hlgb_records FOR EACH ROW WHEN (NEW.module IN ('capacityAssignments','materialChecklists') AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.hlgb_sync_location_after_assignment_v9430();
