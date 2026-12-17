-- Performance: invoice-wise payment lookups (balance, paid totals, razorpay
-- verify/webhook, reports) filter/join on payments.invoice_id without an index.
CREATE INDEX IF NOT EXISTS "payments_invoice_idx" ON "payments" USING btree ("invoice_id");
