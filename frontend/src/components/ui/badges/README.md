# Enum Display Badges

This directory contains reusable badge components for displaying backend enum values in a user-friendly format.

## Problem

Backend enums like `platform_user`, `organization_account`, `PHARMACY` are not user-friendly when displayed directly in the UI.

## Solution

Use dedicated badge components that:
1. Format enum values into readable text (e.g., `platform_owner` → "Platform Owner")
2. Apply consistent, semantic color coding
3. Optionally show icons for better visual recognition
4. Support dark mode

## Components

### RoleBadge
Displays user roles with appropriate color coding.

```tsx
import { RoleBadge } from '@/components/ui/badges';

<RoleBadge role="platform_owner" /> // Shows: "Platform Owner" (purple)
<RoleBadge role="organization_admin" /> // Shows: "Organization Admin" (green)
```

### OrgTypeBadge
Displays organization types with semantic colors.

```tsx
import { OrgTypeBadge } from '@/components/ui/badges';

<OrgTypeBadge orgType="PHARMACY" /> // Shows: "Pharmacy" (emerald)
<OrgTypeBadge orgType="SUPPLIER" /> // Shows: "Supplier" (amber)
```

### UserTypeBadge
Displays user account types with icons.

```tsx
import { UserTypeBadge } from '@/components/ui/badges';

<UserTypeBadge userType="PLATFORM" /> // Shows: Shield icon + "Platform User"
<UserTypeBadge userType="ORGANIZATION" showIcon={false} /> // Shows: "Organization Account" (no icon)
```

## Usage in Tables

```tsx
import { RoleBadge, OrgTypeBadge, UserTypeBadge } from '@/components/ui/badges';

function UsersTable({ users }) {
  return (
    <Table>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell>{user.name}</TableCell>
            <TableCell><UserTypeBadge userType={user.accountType} /></TableCell>
            <TableCell><RoleBadge role={user.role} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
```

## Usage in Forms

```tsx
import { formatOrgType } from '@/lib/formatters';

<Select>
  <SelectTrigger>
    <SelectValue placeholder="Select organization type" />
  </SelectTrigger>
  <SelectContent>
    {Object.entries(ORG_TYPES).map(([key, value]) => (
      <SelectItem key={value} value={value}>
        {formatOrgType(value)}
      </SelectItem>
    ))}
  </SelectContent>
</Select>
```

## Direct Text Formatting

If you need just the formatted text without styling:

```tsx
import { formatRole, formatOrgType, formatUserType } from '@/lib/formatters';

const roleText = formatRole('platform_owner'); // "Platform Owner"
const orgText = formatOrgType('PHARMACY'); // "Pharmacy"
const userText = formatUserType('PLATFORM'); // "Platform User"
```

## Color Scheme

- **Platform Owner**: Purple
- **Platform Admin**: Blue
- **Organization Admin**: Green
- **Organization Member**: Gray
- **Pharmacy**: Emerald
- **Supplier**: Amber
- **Distributor**: Sky Blue
- **Buyer**: Violet
- **Platform User**: Indigo
- **Organization Account**: Teal
