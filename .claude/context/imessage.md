# iMessage Database Reference

## Generate Schema Locally

Run this command to generate the full schema:

```bash
sqlite3 ~/Library/Messages/chat.db ".schema" > .claude/context/imessage-schema.sql
```

## Key Tables (Quick Reference)

### message
- `ROWID` - Primary key
- `text` - Message content
- `handle_id` - FK to handle table
- `date` - Core Data timestamp
- `is_from_me` - 1 = sent, 0 = received

### handle
- `ROWID` - Primary key  
- `id` - Phone number or email

### chat_message_join
- Links chats to messages

## Timestamp Conversion

iMessage uses Core Data timestamps (seconds since 2001-01-01, in nanoseconds):

```typescript
function toUnixTimestamp(coreDataTimestamp: number): number {
  return Math.floor(coreDataTimestamp / 1_000_000_000) + 978307200;
}

function toDate(coreDataTimestamp: number): Date {
  return new Date(toUnixTimestamp(coreDataTimestamp) * 1000);
}
```

## Useful Query

```sql
SELECT 
  m.ROWID as id,
  m.text,
  m.date,
  m.is_from_me,
  h.id as contact_id
FROM message m
JOIN handle h ON m.handle_id = h.ROWID
WHERE m.text IS NOT NULL
  AND m.text != ''
ORDER BY m.date DESC
LIMIT 100;
```

## Access Requirements

- Full Disk Access required (System Settings → Privacy & Security → Full Disk Access)
- Grant to Terminal.app or your IDE
- Database is read-only for our purposes
