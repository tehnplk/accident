-- People who signed in with https://sso.plkhealth.go.th. A super user must approve them before they can see patients.
CREATE TABLE IF NOT EXISTS public.sso_users (
  sub           TEXT PRIMARY KEY,
  full_name     TEXT NOT NULL DEFAULT '',
  org_code      TEXT NOT NULL DEFAULT '',
  org_name      TEXT NOT NULL DEFAULT '',
  job_position  TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'blocked')),
  is_super      BOOLEAN NOT NULL DEFAULT false,
  decided_by    TEXT REFERENCES public.sso_users (sub),
  decided_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Only approved staff of the provincial health office can be super users.
  CHECK (NOT is_super OR (status = 'approved' AND org_code = '00051'))
);

-- First super user, after that person has signed in once:
-- UPDATE public.sso_users SET status = 'approved', is_super = true, decided_at = now() WHERE sub = '...';
