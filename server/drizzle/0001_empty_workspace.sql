-- Schema-only initialization. Never overwrite an existing business profile.
INSERT INTO public.business_settings (id, business_name, currency_code, currency_symbol, low_stock_threshold, date_format)
VALUES (1, 'My business', 'GBP', '£', 10, 'DD/MM/YYYY')
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.protect_stock_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements are immutable';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS immutable_stock_ledger ON public.stock_movements;
--> statement-breakpoint
CREATE TRIGGER immutable_stock_ledger BEFORE UPDATE OR DELETE ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.protect_stock_ledger();
