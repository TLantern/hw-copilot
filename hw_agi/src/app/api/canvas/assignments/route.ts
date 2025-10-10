import { NextResponse } from "next/server";
import { findUserById, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function GET(request: Request) {
  try {
    // Get query parameters
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '5');
    const offset = parseInt(searchParams.get('offset') || '0');
    const showOverdue = searchParams.get('overdue') === 'true';

    // Get authentication token from cookies
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Verify the token
    const authUser = verifyAuthToken(token);
    if (!authUser) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    // Get user details
    const user = findUserById(authUser.userId);
    if (!user || !user.canvasUrl || !user.canvasApiToken) {
      return NextResponse.json({ error: "Canvas not connected" }, { status: 400 });
    }

    // Fetch courses from Canvas
    const coursesResponse = await fetch(`${user.canvasUrl}/api/v1/courses?enrollment_state=active&per_page=100`, {
      headers: {
        'Authorization': `Bearer ${user.canvasApiToken}`
      }
    });

    if (!coursesResponse.ok) {
      return NextResponse.json({ error: "Failed to fetch courses from Canvas" }, { status: 500 });
    }

    const courses = await coursesResponse.json();
    console.log(`Found ${courses.length} courses`);

    // Fetch assignments for each course
    const allAssignments = [];
    for (const course of courses) {
      try {
        const assignmentsResponse = await fetch(
          `${user.canvasUrl}/api/v1/courses/${course.id}/assignments?per_page=100&include[]=submission`,
          {
            headers: {
              'Authorization': `Bearer ${user.canvasApiToken}`
            }
          }
        );

        if (assignmentsResponse.ok) {
          const assignments = await assignmentsResponse.json();
          // Add course info to each assignment
          const assignmentsWithCourse = assignments.map((assignment: any) => ({
            ...assignment,
            course_id: course.id,  // Ensure course_id is always present
            course_name: course.name,
            course_code: course.course_code
          }));
          allAssignments.push(...assignmentsWithCourse);
        }
      } catch (error) {
        console.error(`Failed to fetch assignments for course ${course.id}:`, error);
      }
    }

    // Sort assignments: due dates first (by date), then undated assignments (by name)
    let sortedAssignments = allAssignments.sort((a, b) => {
      // Assignments with due dates come first, sorted by due date
      if (a.due_at && b.due_at) {
        return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
      }
      if (a.due_at && !b.due_at) return -1; // a has due date, comes first
      if (!a.due_at && b.due_at) return 1;  // b has due date, comes first
      // Both have no due date, sort by name
      return (a.name || '').localeCompare(b.name || '');
    });

    // Filter assignments based on overdue parameter
    const now = new Date();
    let filteredAssignments;
    
    if (showOverdue) {
      // Show only overdue assignments that haven't been truly submitted
      filteredAssignments = sortedAssignments.filter(assignment => {
        if (!assignment.due_at) return false;
        const isOverdue = new Date(assignment.due_at) < now;
        
        // Check if truly submitted by looking at submission state
        const submission = assignment.submission;
        const isSubmitted = submission && 
          submission.workflow_state !== 'unsubmitted' && 
          submission.submitted_at !== null &&
          submission.submitted_at !== undefined;
        
        return isOverdue && !isSubmitted;
      });
      
      // Sort overdue assignments with most recently due first (descending)
      filteredAssignments.sort((a, b) => {
        return new Date(b.due_at).getTime() - new Date(a.due_at).getTime();
      });
    } else {
      // Default: show upcoming assignments (exclude overdue)
      filteredAssignments = sortedAssignments.filter(assignment => {
        // Keep assignments without due dates
        if (!assignment.due_at) return true;
        // Keep assignments that are not overdue
        return new Date(assignment.due_at) >= now;
      });
    }

    const assignmentsWithDueDates = filteredAssignments.filter(assignment => assignment.due_at);
    const overdueCount = sortedAssignments.filter(a => a.due_at && new Date(a.due_at) < now).length;
    console.log(`Found ${sortedAssignments.length} total assignments (${filteredAssignments.length} ${showOverdue ? 'overdue' : 'upcoming'}, ${showOverdue ? '' : overdueCount + ' overdue hidden'})`);

    // Apply pagination
    const paginatedAssignments = filteredAssignments.slice(offset, offset + limit);
    const hasMore = offset + limit < filteredAssignments.length;

    return NextResponse.json({
      assignments: paginatedAssignments,
      total: filteredAssignments.length,
      totalAll: sortedAssignments.length,
      overdueHidden: overdueCount,
      totalWithDueDates: assignmentsWithDueDates.length,
      hasMore,
      nextOffset: hasMore ? offset + limit : null
    });

  } catch (e) {
    console.error("Assignments fetch error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
} 