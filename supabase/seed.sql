BEGIN;

INSERT INTO public.employees
    (full_name, department, email)
SELECT
    'Demo Employee ' || LPAD(i::text, 2, '0'),
    CASE (i - 1) % 5
        WHEN 0 THEN 'IT'
        WHEN 1 THEN 'Logistics'
        WHEN 2 THEN 'Finance'
        WHEN 3 THEN 'HR'
        ELSE 'Programs'
    END,
    'employee' || i || '@example.com'
FROM generate_series(1, 10) AS g(i);


INSERT INTO public.assets
    (asset_tag, serial_number, category, brand,
     model, status, employee_id, location,
     purchase_date, notes)
SELECT
    'IT-' || LPAD(i::text, 3, '0'),

    'SN-DEMO-' || LPAD(i::text, 5, '0'),

    CASE
        WHEN i <= 40 THEN 'Laptop'
        WHEN i <= 50 THEN 'Desktop'
        WHEN i <= 58 THEN 'Printer'
        ELSE 'Network Equipment'
    END,

    CASE
        WHEN i <= 50 THEN 'HP'
        WHEN i <= 58 THEN 'Canon'
        ELSE 'Cisco'
    END,

    CASE
        WHEN i <= 40 THEN 'ProBook 450'
        WHEN i <= 50 THEN 'EliteDesk 800'
        WHEN i <= 58 THEN 'i-SENSYS'
        ELSE 'SG250'
    END,

    CASE
        WHEN i <= 42 THEN 'Assigned'
        WHEN i <= 60 THEN 'Available'
        ELSE 'Maintenance'
    END,

    CASE
        WHEN i <= 42 THEN e.id
        ELSE NULL
    END,

    CASE
        WHEN i % 2 = 0 THEN 'Main Office'
        ELSE 'Field Office'
    END,

    CURRENT_DATE - i,

    'Sample IT equipment'

FROM generate_series(1, 65) AS g(i)
JOIN public.employees e
    ON e.email =
       'employee' || (((i - 1) % 10) + 1)
       || '@example.com';

INSERT INTO public.maintenance
    (asset_id, issue, status, cost)
SELECT
    id,
    'Equipment inspection and repair',
    'Open',
    25.00
FROM public.assets
WHERE status = 'Maintenance'
AND asset_tag IN (
    'IT-061',
    'IT-062',
    'IT-063',
    'IT-064',
    'IT-065'
);

COMMIT;
