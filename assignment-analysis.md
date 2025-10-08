# Assignment Visibility Analysis

## Issue: Not All Assignments Are Showing

### Root Cause Identified

The Canvas API route is **filtering out assignments without due dates** on line 75-76:

```typescript
// Filter assignments that have due dates and sort by due date
const assignmentsWithDueDates = allAssignments
  .filter(assignment => assignment.due_at)  // ← THIS IS THE PROBLEM
  .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
```

### Why This Happens

1. **Canvas Assignments Without Due Dates**: Many assignments in Canvas don't have due dates set:
   - Draft assignments
   - Practice exercises
   - Optional assignments
   - Assignments with "Available from/until" dates but no specific due date
   - Assignments where instructors forgot to set due dates

2. **Frontend Pagination**: The dashboard only shows 5 assignments at a time with pagination

3. **API Limitations**: Currently fetching 100 assignments per course, but this might not be enough for courses with many assignments

### Current Filtering Logic

**File**: `hw-agi/src/app/api/canvas/assignments/route.ts`

```typescript
// What's currently happening:
1. Fetch all courses (enrollment_state=active, per_page=100)
2. For each course, fetch assignments (per_page=100)
3. Filter OUT assignments without due_at
4. Sort by due date (earliest first)
5. Apply pagination (limit=5, offset-based)
```

### Solutions

#### Immediate Fix: Show All Assignments
Remove the due date filter and handle sorting more gracefully:

```typescript
// Instead of filtering by due_at, sort with due dates first, then undated
const sortedAssignments = allAssignments.sort((a, b) => {
  // Assignments with due dates come first, sorted by due date
  if (a.due_at && b.due_at) {
    return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
  }
  if (a.due_at && !b.due_at) return -1; // a has due date, comes first
  if (!a.due_at && b.due_at) return 1;  // b has due date, comes first
  // Both have no due date, sort by name or creation date
  return (a.name || '').localeCompare(b.name || '');
});
```

#### Additional Improvements

1. **Increase Per-Page Limits**: Bump from 100 to 200+ for courses/assignments
2. **Add Assignment Status Filter**: Include workflow_state to show/hide published vs unpublished
3. **Frontend Enhancement**: Add filter controls to show/hide assignments without due dates
4. **Better Pagination**: Increase default limit from 5 to 20+ assignments

### Canvas Assignment States

Assignments can have these workflow states:
- `published` - Visible to students
- `unpublished` - Hidden from students (drafts)
- `deleted` - Soft deleted

### Recommended Changes

1. **Remove due date requirement** (immediate fix)
2. **Add optional filters** for:
   - Assignments with/without due dates
   - Published vs unpublished
   - Date ranges
3. **Increase pagination limits**
4. **Add assignment counts** to help debug

### Files to Modify

1. `/hw-agi/src/app/api/canvas/assignments/route.ts` - Remove due date filter
2. `/hw-agi/src/app/dashboard/page.tsx` - Increase limit, add debug info
3. `/hw-agi/src/components/ui/expandable-assignment-card.tsx` - Handle assignments without due dates

### Testing

After implementing fixes, test with:
- Courses that have assignments without due dates
- Courses with many assignments (>100)
- Mixed published/unpublished assignments
- Different Canvas instances/schools 