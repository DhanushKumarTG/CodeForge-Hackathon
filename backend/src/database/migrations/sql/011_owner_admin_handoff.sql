-- Allow Owner and Admin roles to join live handoff calls and respond to handoff alerts.
update roles
set can_join_calls = true,
    permissions = case
      when 'handoff.respond' = any(permissions) then permissions
      else array_append(permissions, 'handoff.respond')
    end
where key in ('owner', 'admin');
