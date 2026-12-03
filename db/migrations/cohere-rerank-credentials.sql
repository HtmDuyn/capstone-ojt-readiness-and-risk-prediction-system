BEGIN;

CREATE TABLE IF NOT EXISTS public."CohereRerankCredentials" (
  "Singleton" boolean PRIMARY KEY CHECK ("Singleton"),
  "EncryptedApiKey" text NOT NULL,
  "UpdatedBy" integer REFERENCES public."Users"("UserID") ON DELETE SET NULL,
  "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public."CohereRerankCredentials" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."CohereRerankCredentials" FROM PUBLIC;
DO $cohere_permissions$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON public."CohereRerankCredentials" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON public."CohereRerankCredentials" FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT SELECT, INSERT, UPDATE ON public."CohereRerankCredentials" TO service_role; END IF;
END;
$cohere_permissions$;

COMMIT;
