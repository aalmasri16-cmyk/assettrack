UPDATE public.profiles
SET role = 'admin'
WHERE id = (
    SELECT id
    FROM auth.users
    WHERE email = 'admin@example.com'
);

SELECT
    u.email,
    p.full_name,
    p.role
FROM public.profiles p
JOIN auth.users u ON p.id = u.id
ORDER BY p.role;
