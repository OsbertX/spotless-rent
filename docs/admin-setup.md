# Administrator account setup

SpotlessRent deliberately excludes `admin` from public registration. To provision an administrator:

1. Register the account through the app as a normal tenant.
2. Connect to PostgreSQL using a trusted database administrator account.
3. Promote the account with the SQL below, replacing the example email.

```sql
UPDATE users
SET role = 'admin'
WHERE email = LOWER('admin@example.com');
```

4. Confirm exactly one row was updated.
5. Sign out and sign back in so the newly issued JWT contains the admin role.

Do not expose role promotion through a public endpoint or let a user choose the admin role in registration. Keep administrator accounts limited to trusted project operators.