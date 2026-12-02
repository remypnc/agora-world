-- Prototype only. Apply exclusively to a dedicated AGORA test database.
-- No customer data or real payments. Server role only; never expose credentials.
BEGIN;
CREATE SCHEMA IF NOT EXISTS agora_delivery;
REVOKE ALL ON SCHEMA agora_delivery FROM PUBLIC;
CREATE TABLE IF NOT EXISTS agora_delivery.reservations (
 event_id text PRIMARY KEY CHECK (event_id LIKE 'evt_%'),
 session_id text UNIQUE NOT NULL CHECK (session_id LIKE 'cs_test_%'),
 created_at timestamptz NOT NULL DEFAULT now(),
 delivered_at timestamptz,
 receipt_id uuid UNIQUE,
 CHECK ((delivered_at IS NULL) = (receipt_id IS NULL))
);
REVOKE ALL ON agora_delivery.reservations FROM PUBLIC;
ALTER TABLE agora_delivery.reservations ENABLE ROW LEVEL SECURITY;
-- Call only after server-side signature and payment contract validation.
CREATE OR REPLACE FUNCTION agora_delivery.reserve(p_event text,p_session text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog AS $$
 WITH inserted AS (
 INSERT INTO agora_delivery.reservations(event_id,session_id)
 VALUES(p_event,p_session) ON CONFLICT DO NOTHING RETURNING 1
 ) SELECT EXISTS(SELECT 1 FROM inserted);
$$;
-- Atomic synthetic receipt issuance; retries return the same receipt.
-- This does not deliver a premium asset or send email.
CREATE OR REPLACE FUNCTION agora_delivery.issue_fixture(p_session text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE result uuid;
BEGIN
 UPDATE agora_delivery.reservations
 SET receipt_id=COALESCE(receipt_id,gen_random_uuid()),
 delivered_at=COALESCE(delivered_at,now())
 WHERE session_id=p_session RETURNING receipt_id INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown reservation'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION agora_delivery.reserve(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION agora_delivery.issue_fixture(text) FROM PUBLIC;
COMMIT;
-- Manual test on isolated database, rollback leaves no fixture data:
BEGIN;
DO $$
DECLARE a uuid; b uuid;
BEGIN
 IF NOT agora_delivery.reserve('evt_agora_fixture','cs_test_agora_fixture') THEN RAISE EXCEPTION 'reserve failed'; END IF;
 IF agora_delivery.reserve('evt_agora_fixture2','cs_test_agora_fixture') THEN RAISE EXCEPTION 'duplicate session accepted'; END IF;
 IF agora_delivery.reserve('evt_agora_fixture','cs_test_agora_fixture2') THEN RAISE EXCEPTION 'duplicate event accepted'; END IF;
 a:=agora_delivery.issue_fixture('cs_test_agora_fixture');
 b:=agora_delivery.issue_fixture('cs_test_agora_fixture');
 IF a IS NULL OR a IS DISTINCT FROM b THEN RAISE EXCEPTION 'receipt not idempotent'; END IF;
END;
$$;
ROLLBACK;
