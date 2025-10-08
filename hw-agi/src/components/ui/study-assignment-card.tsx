"use client";

import React, { useRef, useEffect } from "react";
import { motion, AnimatePresence, useTransform } from "framer-motion";
import { FileText, X } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useExpandable } from "@/hooks/use-expandable";

interface Assignment {
  id: string;
  name: string;
  course_name: string;
  course_code: string;
  due_at: string;
  description?: string;
  points_possible?: number;
  submission_types?: string[];
}

interface StudyAssignmentCardProps {
  assignment: Assignment;
  isOtherExpanded: boolean;
  onToggleExpand: (assignmentId: string, isExpanding: boolean) => void;
  onAssignAgent: (assignmentId: string) => void;
  isFullPage: boolean;
  isHidden: boolean;
  onCloseFullPage: () => void;
}


export function StudyAssignmentCard({
  assignment,
  isOtherExpanded,
  onToggleExpand,
  onAssignAgent,
  isFullPage,
  isHidden,
  onCloseFullPage,
}: StudyAssignmentCardProps) {
  const { isExpanded, toggleExpand, animatedHeight } = useExpandable();
  const contentRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const doubledHeight = useTransform(animatedHeight, (h) => h);

  const scrollCardUnderHeader = () => {
    const el = rootRef.current;
    if (!el) return;
    const headerOffsetPx = 128;

    const getScrollContainer = (node: HTMLElement | null): HTMLElement | 'window' => {
      let n: HTMLElement | null = node;
      while (n && n !== document.body) {
        const style = getComputedStyle(n);
        const canScrollY = /(auto|scroll)/.test(style.overflowY);
        if (canScrollY && n.scrollHeight > n.clientHeight) return n;
        n = n.parentElement;
      }
      return 'window';
    };

    const container = getScrollContainer(el);
    const target = (container === 'window' ? window.scrollY : (container as HTMLElement).scrollTop)
      + el.getBoundingClientRect().top
      - headerOffsetPx;

    if (container === 'window') {
      window.scrollTo({ top: target, behavior: 'smooth' });
    } else {
      (container as HTMLElement).scrollTo({ top: target, behavior: 'smooth' });
    }
  };


  useEffect(() => {
    if (contentRef.current) {
      // Use requestAnimationFrame to ensure DOM has updated
      requestAnimationFrame(() => {
        if (contentRef.current) {
          animatedHeight.set(isExpanded ? contentRef.current.scrollHeight : 0);
        }
      });
    }
  }, [isExpanded, animatedHeight]);

  const handleToggle = () => {
    const willBeExpanded = !isExpanded;
    onToggleExpand(assignment.id, willBeExpanded);
    toggleExpand();
    
    if (willBeExpanded) {
      // wait for layout to update, then scroll the page so card sits under header
      setTimeout(scrollCardUnderHeader, 130);
    }
  };

  const formatDueDate = (dueDate: string) => {
    if (!dueDate) {
      return {
        date: 'No due date',
        time: '',
        isOverdue: false,
      };
    }
    const date = new Date(dueDate);
    return {
      date: date.toLocaleDateString(),
      time: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isOverdue: date < new Date(),
    };
  };

  const dueInfo = formatDueDate(assignment.due_at);

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 1, scale: 1 }}
      animate={{
        opacity: isHidden ? 0 : isOtherExpanded && !isExpanded ? 0 : 1,
        scale: isFullPage ? 1 : isOtherExpanded && !isExpanded ? 0.98 : 1,
        y: isFullPage ? -50 : isOtherExpanded && !isExpanded ? -25 : 0,
        height: isFullPage ? 'calc(100vh - 200px)' : 'auto',
      }}
      transition={{ duration: 0.5, ease: "easeInOut" }}
      className={`${isFullPage ? 'fixed top-32 left-1/2 transform -translate-x-1/2 w-[90vw] max-w-6xl z-50' : 'w-full relative'} ${isExpanded ? 'z-50' : 'z-10'}`}
    >
      <Card
        className={`cursor-pointer transition-all duration-300 hover:shadow-lg ${
          isExpanded || isFullPage ? "ring-2 ring-blue-200 shadow-xl bg-white" : ""
        } ${isFullPage ? 'h-full overflow-auto' : 'overflow-visible'}`}
      >
        <CardHeader className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              
              <h4 className="font-semibold text-lg leading-tight">
                {assignment.name}
              </h4>
              <p className="text-sm text-muted-foreground mt-1">
                {assignment.course_name}
              </p>
            </div>
            <div className="flex items-center gap-4">
                             <div className="text-right">
                 {assignment.points_possible && (
                   <div className="flex items-center justify-end mb-1">
                     <FileText className="h-4 w-4 mr-2 text-green-500" />
                     <span className="text-sm font-medium">{assignment.points_possible} points</span>
                   </div>
                 )}
                 <p className="text-xs text-muted-foreground">
                   {assignment.due_at ? `Due: ${dueInfo.date} ${dueInfo.time}` : 'No due date set'}
                 </p>
               </div>
              {isFullPage ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggle();
                  }}
                  className="shrink-0"
                >
                  <X className="h-4 w-4 mr-2" />
                  Close
                </Button>
              ) : (
                <div className="flex flex-col items-end gap-2 w-[140px]">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle();
                    }}
                    className="shrink-0 w-full"
                  >
                    {isExpanded ? "Close" : "Study Mode"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle();
                    }}
                    variant="outline"
                    className="shrink-0 w-full text-blue-700 border-blue-300 hover:bg-blue-50"
                  >
                    Study
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <motion.div
            style={{ height: isFullPage || isExpanded ? 'auto' : doubledHeight }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="overflow-visible"
          >
            <div ref={contentRef}>
              <AnimatePresence>
                {(isExpanded || isFullPage) && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-4 pt-2"
                  >
                    {/* Study Mode Options */}
                    <div className="space-y-3">
                      <Button 
                        className="w-full bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                        onClick={() => {
                          // TODO: Implement flashcards functionality
                          console.log('Flashcards clicked');
                        }}
                      >
                        Flashcards
                      </Button>
                      
                      <Button 
                        className="w-full bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                        onClick={() => {
                          // TODO: Implement practice quizzes functionality
                          console.log('Practice Quizzes clicked');
                        }}
                      >
                        Practice Quizzes
                      </Button>
                      
                      <Button 
                        className="w-full bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                        onClick={() => {
                          // TODO: Implement summaries/key notes functionality
                          console.log('Summaries/Key notes clicked');
                        }}
                      >
                        Summaries/Key notes
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
