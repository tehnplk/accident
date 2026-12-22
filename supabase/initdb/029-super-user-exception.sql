-- One approved account outside the provincial health office may be a super user, by special decision.
ALTER TABLE public.sso_users
  DROP CONSTRAINT IF EXISTS sso_users_check,
  ADD CONSTRAINT sso_users_check CHECK (
    NOT is_super
    OR (status = 'approved' AND (org_code = '00051' OR sub = '2a6b50d8-74f4-437d-b4fa-d597ecdfb02f'))
  );
