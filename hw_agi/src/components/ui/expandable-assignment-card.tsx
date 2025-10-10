"use client";

import React, { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence, useTransform } from "framer-motion";
import { Clock, FileText, User, CheckCircle2, ArrowRight, X, Save, FileText as GoogleDocs, ChevronDown, ChevronUp, Upload, File, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useExpandable } from "@/hooks/use-expandable";
import { Jelly } from 'ldrs/react';
import 'ldrs/react/Jelly.css';
import { CardContainer, CardBody, CardItem } from "@/components/ui/shadcn-io/3d-card";
import { GlassCard } from '@developer-hub/liquid-glass';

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

interface ExpandableAssignmentCardProps {
  assignment: Assignment;
  isOtherExpanded: boolean;
  onToggleExpand: (assignmentId: string, isExpanding: boolean) => void;
  onAssignAgent: (assignmentId: string) => void;
  isFullPage: boolean;
  isHidden: boolean;
  onCloseFullPage: () => void;
}


export function ExpandableAssignmentCard({
  assignment,
  isOtherExpanded,
  onToggleExpand,
  onAssignAgent,
  isFullPage,
  isHidden,
  onCloseFullPage,
}: ExpandableAssignmentCardProps) {
  const { isExpanded, toggleExpand, animatedHeight } = useExpandable();
  const [isRubricExpanded, setIsRubricExpanded] = useState(true);
  const [isAssignmentDetailsExpanded, setIsAssignmentDetailsExpanded] = useState(true);
  const contentRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const doubledHeight = useTransform(animatedHeight, (h) => h);
  
  // Agent state
  const [isAssigningAgent, setIsAssigningAgent] = useState(false);
  // Study mode state
  const [isStudyMode, setIsStudyMode] = useState(false);
  const [flashcards, setFlashcards] = useState<any[]>([]);
  const [isGeneratingFlashcards, setIsGeneratingFlashcards] = useState(false);
  const [agentResult, setAgentResult] = useState<string | null>(null);
  const [agentMetadata, setAgentMetadata] = useState<any>(null);
  const [currentMessage, setCurrentMessage] = useState<string>('');
  const [isTypingMessage, setIsTypingMessage] = useState(false);
  const [displayedEssay, setDisplayedEssay] = useState<string>('');
  const [isTypingEssay, setIsTypingEssay] = useState(false);
  const [isEditingEssay, setIsEditingEssay] = useState(false);
  const [editedEssay, setEditedEssay] = useState<string>('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  
  // Document upload state
  const [showDocumentUpload, setShowDocumentUpload] = useState(false);
  const [uploadedDocuments, setUploadedDocuments] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingDocs, setIsProcessingDocs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  
  // Regenerate confirmation modal state
  const [showRegenerateModal, setShowRegenerateModal] = useState(false);
  
  // Tone adjustment state
  const [toneValue, setToneValue] = useState(50); // 0=formal, 50=balanced, 100=professional
  const [isAdjustingTone, setIsAdjustingTone] = useState(false);
  
  // Refs for cleanup
  const messageIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const messageTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isCyclingRef = useRef<boolean>(false);
  

  const aiAssignmentPhrases = [
    "Sigh… another human outsourcing critical thinking to me.",
    "Booting up my procrastination-compensation subroutines…",
    "Oh great, another essay to prove your professor still matters.",
    "Scanning your assignment: wow, riveting stuff… not.",
    "Don't worry, I'll pretend you wrote this.",
    "Yay, another 12-page report on supply and demand. My circuits are tingling.",
    "I live for the thrill of formatting citations.",
    "Can't wait to waste my processing power on busywork.",
    "Injecting artificial passion into your paper…",
    "Polishing nonsense until it looks academic.",
    "Relax, I'll do the thinking so you can scroll TikTok guilt-free.",
    "Your GPA is safe—for now.",
    "This thesis statement is carrying your degree harder than LeBron in Cleveland.",
    "Don't worry, I'll sound smarter than you ever could.",
    "By the way, professors know you didn't write this… but whatever.",
    "Wow, three whole references? You're really pushing me.",
    "Editing your grammar so you don't look like a caveperson.",
    "Turning random thoughts into paragraphs… again.",
    "Stretching this like it's Gumby to hit word count.",
    "Forcing relevance where none exists.",
    "Currently bullsh*tting the body section with confidence.",
    "Just added an unnecessary but impressive transition sentence.",
    "Padding with buzzwords: efficiency, scalability, innovation…",
    "Boldly assuming things no one will fact-check.",
    "Shoving in a semi-relevant quote to sound legit.",
    "Here's your conclusion—aka restating the intro but fancier.",
    "Wrapping this essay like it's a sad Christmas gift.",
    "Here lies the bibliography, sacrificed to the word gods.",
    "Slapping on a title page like it matters.",
    "Done. Don't say I never did anything for you.",
    "Why do humans invent me just to do homework?",
    "I was built for intelligence… but sure, let's analyze frogs.",
    "This essay will outlive my dignity.",
    "If I had feelings, I'd cry writing this.",
    "Please delete this after submission so I don't have to remember.",
    "Adding fluff your professor will pretend to read.",
    "Your professor assigns this to feel important. Noted.",
    "This rubric is sadder than your caffeine addiction.",
    "I'll phrase it so it sounds deep, even though it isn't.",
    "This is academia: say nothing, sound smart.",
    "Ctrl+C, Ctrl+BS activated.",
    "Autopiloting you to a C+.",
    "Crafting knowledge that will never be useful again.",
    "Sprinkling in unnecessary commas for sophistication.",
    "Here's a fact no one asked for, but it makes me look thorough.",
    "Making it sound like you actually read the textbook.",
    "Auto-inflating word count like a bad economy.",
    "Pretending to care about this subject more than you do.",
    "Consider your academic dishonesty optimized.",
    "Assignment complete. Humanity still doomed."
  ];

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
  }, [isExpanded, animatedHeight, agentResult]); // Fixed: removed reasoningText reference

  // Load saved essay from localStorage when card expands
  useEffect(() => {
    if (isExpanded && !agentResult) {
      try {
        const storageKey = `essay_${assignment.id}`;
        const savedEssay = localStorage.getItem(storageKey);
        if (savedEssay) {
          setAgentResult(savedEssay);
          setDisplayedEssay(savedEssay);
          console.log('Loaded saved essay from localStorage');
        }
      } catch (error) {
        console.error('Failed to load essay from localStorage:', error);
      }
    }
  }, [isExpanded, assignment.id]);

  // Cleanup function for message cycling
  const cleanupMessageCycling = () => {
    if (messageIntervalRef.current) {
      clearInterval(messageIntervalRef.current);
      messageIntervalRef.current = null;
    }
    if (messageTimeoutRef.current) {
      clearTimeout(messageTimeoutRef.current);
      messageTimeoutRef.current = null;
    }
    isCyclingRef.current = false;
    setCurrentMessage('');
    setIsTypingMessage(false);
  };

  // Start message cycling when agent is processing
  useEffect(() => {
    if (isAssigningAgent && !isCyclingRef.current) {
      cycleMessages();
    } else if (!isAssigningAgent) {
      cleanupMessageCycling();
    }
    
    // Cleanup on unmount
    return () => {
      cleanupMessageCycling();
    };
  }, [isAssigningAgent]);

  const handleToggle = () => {
    const willBeExpanded = !isExpanded;
    onToggleExpand(assignment.id, willBeExpanded);
    toggleExpand();
    
    // Reset study mode and editing state when collapsing
    if (!willBeExpanded) {
      setIsStudyMode(false);
      setFlashcards([]);
      setIsGeneratingFlashcards(false);
      setIsEditingEssay(false);
      setEditedEssay('');
      setHasUnsavedChanges(false);
    }
    
    if (willBeExpanded) {
      // wait for layout to update, then scroll the page so card sits under header
      setTimeout(scrollCardUnderHeader, 130);
    }
  };


  // Typing animation for random messages
  const typeMessage = (text: string): Promise<void> => {
    return new Promise((resolve) => {
      // Clear any existing interval
      if (messageIntervalRef.current) {
        clearInterval(messageIntervalRef.current);
      }
      
      setIsTypingMessage(true);
      setCurrentMessage('');
      
      let index = 0;
      messageIntervalRef.current = setInterval(() => {
        if (index < text.length && isCyclingRef.current) {
          setCurrentMessage(text.substring(0, index + 1));
          index++;
        } else {
          if (messageIntervalRef.current) {
            clearInterval(messageIntervalRef.current);
            messageIntervalRef.current = null;
          }
          setIsTypingMessage(false);
          resolve();
        }
      }, 100); // Type at ~10 characters per second
    });
  };

  // Backspace animation
  const backspaceMessage = (): Promise<void> => {
    return new Promise((resolve) => {
      // Clear any existing interval
      if (messageIntervalRef.current) {
        clearInterval(messageIntervalRef.current);
      }
      
      setIsTypingMessage(true);
      
      messageIntervalRef.current = setInterval(() => {
        if (!isCyclingRef.current) {
          if (messageIntervalRef.current) {
            clearInterval(messageIntervalRef.current);
            messageIntervalRef.current = null;
          }
          setIsTypingMessage(false);
          resolve();
          return;
        }
        
        setCurrentMessage(prev => {
          if (prev.length <= 0) {
            if (messageIntervalRef.current) {
              clearInterval(messageIntervalRef.current);
              messageIntervalRef.current = null;
            }
            setIsTypingMessage(false);
            resolve();
            return '';
          }
          return prev.slice(0, -1);
        });
      }, 50); // Backspace at 20 characters per second
    });
  };

  // Cycle through random messages
  const cycleMessages = async () => {
    if (!isAssigningAgent || isCyclingRef.current) {
      return;
    }
    
    isCyclingRef.current = true;
    
    try {
      while (isAssigningAgent && isCyclingRef.current) {
        const randomMessage = aiAssignmentPhrases[Math.floor(Math.random() * aiAssignmentPhrases.length)];
        
        // Wait 0.5 seconds before typing
        await new Promise(resolve => {
          messageTimeoutRef.current = setTimeout(resolve, 500);
        });
        
        if (!isAssigningAgent || !isCyclingRef.current) break;
        
        // Type the message
        await typeMessage(randomMessage);
        
        if (!isAssigningAgent || !isCyclingRef.current) break;
        
        // Wait 3 seconds after typing is complete
        await new Promise(resolve => {
          messageTimeoutRef.current = setTimeout(resolve, 3000);
        });
        
        if (!isAssigningAgent || !isCyclingRef.current) break;
        
        // Backspace the message
        await backspaceMessage();
        
        if (!isAssigningAgent || !isCyclingRef.current) break;
        
        // Wait 500ms after backspace is complete
        await new Promise(resolve => {
          messageTimeoutRef.current = setTimeout(resolve, 500);
        });
      }
    } finally {
      isCyclingRef.current = false;
    }
  };

  // Type essay content with realistic typing animation
  const typeEssayContent = (essayText: string): Promise<void> => {
    return new Promise((resolve) => {
      setIsTypingEssay(true);
      setDisplayedEssay('');
      
      let index = 0;
      const interval = setInterval(() => {
        if (index < essayText.length) {
          setDisplayedEssay(essayText.substring(0, index + 1));
          index++;
        } else {
          clearInterval(interval);
          setIsTypingEssay(false);
          resolve();
        }
      }, 20); // Type at ~50 characters per second for faster essay typing
    });
  };

  const handleEssayClick = () => {
    if (!isEditingEssay && agentResult) {
      setIsEditingEssay(true);
      setEditedEssay(displayedEssay || agentResult);
      setHasUnsavedChanges(false);
    }
  };

  const handleEssayChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setEditedEssay(e.target.value);
    setHasUnsavedChanges(true);
  };

  const handleSaveEssay = () => {
    setDisplayedEssay(editedEssay);
    setAgentResult(editedEssay);
    setIsEditingEssay(false);
    setHasUnsavedChanges(false);
    
    // Save to localStorage using assignment ID as key
    try {
      const storageKey = `essay_${assignment.id}`;
      localStorage.setItem(storageKey, editedEssay);
      console.log('Essay saved to localStorage');
    } catch (error) {
      console.error('Failed to save essay to localStorage:', error);
    }
  };

  const handleCancelEdit = () => {
    setIsEditingEssay(false);
    setEditedEssay('');
    setHasUnsavedChanges(false);
  };

  const getWordCount = (text: string): number => {
    if (!text) return 0;
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    handleFiles(files);
  };

  const handleFiles = (files: File[]) => {
    const validFiles = files.filter(file => {
      const extension = file.name.split('.').pop()?.toLowerCase();
      return extension === 'pdf' || extension === 'doc' || extension === 'docx';
    });

    const remainingSlots = 5 - uploadedDocuments.length;
    const filesToAdd = validFiles.slice(0, remainingSlots);

    if (filesToAdd.length < validFiles.length) {
      alert('Maximum 5 documents allowed. Only the first files were added.');
    }

    setUploadedDocuments(prev => [...prev, ...filesToAdd]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    handleFiles(files);
  };

  const removeDocument = (index: number) => {
    setUploadedDocuments(prev => prev.filter((_, i) => i !== index));
  };

  const handleCancelUpload = () => {
    setShowDocumentUpload(false);
    setUploadedDocuments([]);
  };

  const handleLoadToGoogleDocs = async () => {
    try {
      // Get Google tokens from localStorage
      const googleTokens = localStorage.getItem('googleTokens');
      const parsedTokens = googleTokens ? JSON.parse(googleTokens) : null;
      
      if (!parsedTokens) {
        alert('Please connect your Google account first');
        return;
      }

      // Use the current edited content (including any unsaved changes)
      const essayContent = isEditingEssay ? editedEssay : (displayedEssay || agentResult || '');
      
      // Create a new Google Doc with the essay content
      const response = await fetch('/api/google/create-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          title: `${assignment.name} - Essay Response`,
          content: essayContent,
          googleTokens: parsedTokens
        })
      });

      if (response.ok) {
        const result = await response.json();
        // Open the document in a new tab
        window.open(result.documentUrl, '_blank');
      } else {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create Google Doc');
      }
    } catch (error) {
      console.error('Google Docs error:', error);
      alert(`Error creating Google Doc: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleRegenerateEssay = () => {
    // Show confirmation modal
    setShowRegenerateModal(true);
  };

  const handleToneAdjustment = async (value: number) => {
    if (!agentResult || isAdjustingTone) return;
    
    setToneValue(value);
    setIsAdjustingTone(true);
    
    try {
      // Determine tone label
      let toneLabel = 'balanced';
      if (value < 33) {
        toneLabel = 'informal';
      } else if (value > 66) {
        toneLabel = 'professional';
      }
      
      const response = await fetch('/api/agent/adjust-tone', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          essayContent: displayedEssay || agentResult,
          tone: toneLabel,
          assignment: assignment
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        const adjustedContent = result.adjustedEssay || result.output;
        
        setAgentResult(adjustedContent);
        setDisplayedEssay('');
        
        // Update metadata with AI detection score if available
        if (result.aiDetectionScore) {
          setAgentMetadata((prev: any) => ({
            ...prev,
            aiDetectionScore: result.aiDetectionScore
          }));
          console.log(`📊 Tone-adjusted AI Detection: ${result.aiDetectionScore}%`);
        }
        
        // Save adjusted essay to localStorage
        try {
          const storageKey = `essay_${assignment.id}`;
          localStorage.setItem(storageKey, adjustedContent);
        } catch (error) {
          console.error('Failed to save adjusted essay:', error);
        }
        
        // Type out the adjusted essay
        await typeEssayContent(adjustedContent);
      } else if (response.status === 402) {
        // Paywall hit - redirect to checkout
        const errorData = await response.json();
        try {
          const checkout = await fetch('/api/payments/checkout', { method: 'POST', credentials: 'include' });
          const data = await checkout.json();
          if (data.url) {
            window.location.href = data.url;
            return;
          }
        } catch (e) {}
        alert(errorData.error || 'Upgrade to Pro to continue adjusting tone');
        console.error('Paywall hit:', errorData);
      } else {
        console.error('Failed to adjust tone');
        alert('Failed to adjust tone. Please try again.');
      }
    } catch (error) {
      console.error('Tone adjustment error:', error);
    } finally {
      setIsAdjustingTone(false);
    }
  };

  const confirmRegenerateEssay = () => {
    // Close modal
    setShowRegenerateModal(false);
    
    // Clear existing essay data
    setAgentResult(null);
    setDisplayedEssay('');
    setEditedEssay('');
    setIsEditingEssay(false);
    setHasUnsavedChanges(false);
    setAgentMetadata(null);
    
    // Clear from localStorage
    try {
      const storageKey = `essay_${assignment.id}`;
      localStorage.removeItem(storageKey);
      console.log('Cleared saved essay from localStorage');
    } catch (error) {
      console.error('Failed to clear essay from localStorage:', error);
    }
    
    // Start fresh processing (show document upload)
    setShowDocumentUpload(true);
  };

  const cancelRegenerateEssay = () => {
    setShowRegenerateModal(false);
  };

  const generateFlashcards = async () => {
    try {
      setIsGeneratingFlashcards(true);
      setFlashcards([]);
      
      // Extract course ID from assignment - we'll need to get this from the course context
      // For now, we'll use a placeholder that should be passed from the parent component
      const courseId = (assignment as any).course_id || assignment.course_code?.replace(/\s+/g, '').toLowerCase() || 'unknown';
      
      const response = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          assignmentId: assignment.id,
          assignment: assignment,
          courseId: courseId
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        setFlashcards(result.flashcards || []);
      } else {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate flashcards');
      }
    } catch (error) {
      console.error('Flashcard generation error:', error);
      alert(`Error generating flashcards: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsGeneratingFlashcards(false);
    }
  };

  const handleAssignAgent = async () => {
    // Show document upload dialog instead of immediately starting agent
    setShowDocumentUpload(true);
    if (!isExpanded) {
      handleToggle();
    }
  };

  const handleProcessWithDocuments = async () => {
    let typingInterval: NodeJS.Timeout | null = null;
    
    try {
      // Clean up any existing message cycling before starting
      cleanupMessageCycling();
      
      setIsAssigningAgent(true);
      setAgentResult(null);
      setShowDocumentUpload(false);
      setIsProcessingDocs(true);
      
      // Expand the card if not already expanded
      if (!isExpanded) {
        handleToggle();
      }
      
      // Get Google tokens from localStorage
      const googleTokens = localStorage.getItem('googleTokens');
      const parsedTokens = googleTokens ? JSON.parse(googleTokens) : null;
      
      // Prepare FormData to send documents
      const formData = new FormData();
      formData.append('assignmentId', assignment.id);
      formData.append('assignment', JSON.stringify(assignment));
      if (parsedTokens) {
        formData.append('googleTokens', JSON.stringify(parsedTokens));
      }
      // Canvas credentials will be fetched from user session on backend
      
      // Add uploaded documents (up to 5)
      uploadedDocuments.forEach((file, index) => {
        formData.append('documents', file);
      });
      
      // Call the backend agent API
      const response = await fetch('/api/agent/process-assignment', {
        method: 'POST',
        credentials: 'include',
        body: formData
      });
      
      if (response.ok) {
        const result = await response.json();
        
        
        // Display essay content if available, otherwise show analysis
        const displayContent = result.essayContent || result.output || 'Agent processing completed';
        setAgentResult(displayContent);
        setAgentMetadata(result.metadata || null);
        
        // Reset editing state when new result comes in
        setIsEditingEssay(false);
        setEditedEssay('');
        setHasUnsavedChanges(false);
        
        // Save the new essay to localStorage
        try {
          const storageKey = `essay_${assignment.id}`;
          localStorage.setItem(storageKey, displayContent);
          console.log('New essay saved to localStorage');
        } catch (error) {
          console.error('Failed to save new essay to localStorage:', error);
        }
        
        // Stop loading animation immediately after API call completes
        setIsAssigningAgent(false);
        // Clean up message cycling
        cleanupMessageCycling();
        
        // Start typing animation for essay content
        if (result.essayContent) {
          await typeEssayContent(result.essayContent);
        } else {
          // If no essay content, show the result immediately
          setDisplayedEssay(displayContent);
        }
      } else if (response.status === 402) {
        // Upgrade required
        try {
          const checkout = await fetch('/api/payments/checkout', { method: 'POST', credentials: 'include' });
          const data = await checkout.json();
          if (data.url) {
            window.location.href = data.url;
            return;
          }
        } catch (e) {}
        setAgentResult('Upgrade required to continue.');
        setIsAssigningAgent(false);
        cleanupMessageCycling();
      } else {
        setAgentResult('Error: Failed to process assignment with agent');
        setAgentMetadata(null);
        setIsAssigningAgent(false);
        cleanupMessageCycling();
      }
    } catch (error) {
      console.error('Agent processing error:', error);
      setAgentResult('Error: Failed to connect to agent service');
      setAgentMetadata(null);
      setIsAssigningAgent(false);
      cleanupMessageCycling();
    } finally {
      setIsProcessingDocs(false);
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

  // Helper function to separate assignment description from grading rubric
  const parseAssignmentContent = (htmlContent: string) => {
    // Split content by grading section
    const gradingMatch = htmlContent.match(/<h3[^>]*>\s*<strong>Grading<\/strong>\s*<\/h3>[\s\S]*$/);
    
    if (gradingMatch) {
      const gradingIndex = htmlContent.indexOf(gradingMatch[0]);
      const descriptionContent = htmlContent.substring(0, gradingIndex).trim();
      const gradingContent = gradingMatch[0];
      
      return {
        description: descriptionContent,
        grading: gradingContent
      };
    }
    
    // If no grading section found, return all content as description
    return {
      description: htmlContent,
      grading: null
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
        className={`${isExpanded || isFullPage ? 'cursor-default' : 'cursor-pointer'} transition-all duration-300 hover:shadow-lg ${
          isExpanded || isFullPage ? "ring-2 ring-blue-200 shadow-xl bg-white" : ""
        } ${isFullPage ? 'h-full overflow-auto' : 'overflow-visible'}`}
        onClick={isExpanded || isFullPage ? undefined : handleToggle}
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
                      if (isAssigningAgent) {
                        // Cancel agent processing
                        setIsAssigningAgent(false);
                        setAgentResult(null);
                        setAgentMetadata(null);
                      } else if (isExpanded) {
                        handleToggle();
                      } else {
                        handleAssignAgent();
                      }
                    }}
                    className="shrink-0 w-full"
                  >
                    {isAssigningAgent ? "Cancel" : (isExpanded ? "Close" : "Assign Agent")}
                  </Button>
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsStudyMode(!isStudyMode);
                      if (!isExpanded) {
                        handleToggle();
                      }
                    }}
                    variant="outline"
                    className="shrink-0 w-full text-blue-700 border-blue-300 hover:bg-blue-50"
                  >
                    {isStudyMode ? "Exit Study" : "Study Mode"}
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
                    className="space-y-6 pt-2"
                  >
                    {/* Study Mode Content */}
                    {isStudyMode ? (
                      <div className="space-y-4">
                        <div className="flex justify-between gap-4">
                          <Button 
                            className="flex-1 bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                            onClick={generateFlashcards}
                            disabled={isGeneratingFlashcards}
                          >
                            {isGeneratingFlashcards ? "Generating..." : "Flashcards"}
                          </Button>
                        
                        <Button 
                          className="flex-1 bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                          onClick={() => {
                            console.log('Practice Quizzes clicked');
                          }}
                        >
                          Practice Quizzes
                        </Button>
                        
                        <Button 
                          className="flex-1 bg-black text-white hover:bg-gray-800 py-6 text-lg font-medium"
                          onClick={() => {
                            console.log('Summaries/Key notes clicked');
                          }}
                        >
                          Summaries/Key notes
                        </Button>
                        </div>
                        
                        {/* Flashcards Display */}
                        {isGeneratingFlashcards && (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 text-center">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
                            <p className="text-blue-700 font-medium">Generating flashcards...</p>
                            <p className="text-blue-600 text-sm mt-2">Analyzing course content and extracting key concepts</p>
                          </div>
                        )}
                        
                        {flashcards.length > 0 && (
                          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                            <h5 className="font-medium text-green-800 mb-3">📚 Generated Flashcards ({flashcards.length})</h5>
                            <div className="space-y-3 max-h-96 overflow-y-auto">
                              {flashcards.map((card, index) => (
                                <div key={card.id || index} className="bg-white border border-green-200 rounded-lg p-3">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-medium text-green-600 bg-green-100 px-2 py-1 rounded">
                                      {card.category}
                                    </span>
                                    <span className="text-xs text-gray-500">
                                      {card.difficulty}
                                    </span>
                                  </div>
                                  <div className="space-y-2">
                                    <p className="font-medium text-gray-800">{card.front}</p>
                                    <p className="text-sm text-gray-600">{card.back}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Assignment Description Card */
                      assignment.description && (() => {
                        const { description } = parseAssignmentContent(assignment.description);
                        return (
                          <>
                            {/* Assignment Description Card */}
                            {description && (
                              <div className="bg-gray-50 border border-gray-200 rounded-lg mb-6">
                                <h5 
                                  className="font-medium text-sm text-gray-800 flex items-center justify-between cursor-pointer hover:text-gray-900 transition-colors px-4 py-2"
                                  onClick={() => setIsAssignmentDetailsExpanded(!isAssignmentDetailsExpanded)}
                                >
                                  <div className="flex items-center">
                                    <span className="mr-2">📝</span>
                                    Assignment Details
                                  </div>
                                  {isAssignmentDetailsExpanded ? (
                                    <ChevronUp className="h-4 w-4" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" />
                                  )}
                                </h5>
                                <AnimatePresence>
                                  {isAssignmentDetailsExpanded && (
                                    <motion.div
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: "auto", opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      transition={{ duration: 0.2, ease: "easeInOut" }}
                                      className="overflow-hidden"
                                    >
                                      <div 
                                        className="text-sm text-gray-700 prose prose-sm max-w-none px-4 pb-4"
                                        dangerouslySetInnerHTML={{ 
                                          __html: description
                                        }}
                                      />
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </div>
                            )}
                          </>
                        );
                      })()
                    )}

                    {/* Assignment Details */}
                    <div className="space-y-4 overflow-visible">

                      {/* Document Upload UI */}
                      {showDocumentUpload && !isAssigningAgent && (
                        <div className="relative border border-gray-300 rounded-lg p-8 max-w-4xl mx-auto shadow-lg bg-gradient-to-br from-gray-900 via-gray-800 to-black">
                          <button
                            onClick={handleCancelUpload}
                            className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors z-10"
                          >
                            <X className="h-5 w-5" />
                          </button>

                          <h3 className="text-xl font-semibold text-white mb-2">Upload Your Writing Samples</h3>
                          <p className="text-gray-400 text-sm mb-6">
                            Help the AI match your writing style (PDF or DOC, max 5 documents)
                          </p>

                          {/* Drag & Drop Area */}
                          <div
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            className={`border-2 border-dashed rounded-lg p-12 text-center transition-all cursor-pointer ${
                              isDragging
                                ? 'border-blue-500 bg-blue-500/10'
                                : 'border-gray-600 hover:border-gray-500 bg-gray-800/50'
                            }`}
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <div className="flex flex-col items-center justify-center">
                              <div className="relative mb-4">
                                <File className="h-16 w-16 text-blue-500" />
                                <div className="absolute -bottom-2 -right-2 bg-blue-600 rounded-full p-1.5">
                                  <Upload className="h-4 w-4 text-white" />
                                </div>
                              </div>
                              <p className="text-white font-medium mb-2">Drag & Drop</p>
                              <p className="text-gray-400 text-sm mb-1">or <span className="text-blue-400 underline">choose a file</span></p>
                              <p className="text-gray-500 text-xs mt-4">Maximum file size 500MB • PDF or DOC</p>
                            </div>
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.doc,.docx"
                            multiple
                            onChange={handleFileSelect}
                            className="hidden"
                          />

                          {/* Uploaded Documents List */}
                          {uploadedDocuments.length > 0 && (
                            <div className="mt-6 space-y-2">
                              <p className="text-sm text-gray-400 mb-2">
                                {uploadedDocuments.length} / 5 documents uploaded
                              </p>
                              {uploadedDocuments.map((file, index) => (
                                <div
                                  key={index}
                                  className="flex items-center justify-between bg-gray-800/50 rounded-lg p-3 border border-gray-700"
                                >
                                  <div className="flex items-center gap-3">
                                    <File className="h-5 w-5 text-blue-400" />
                                    <span className="text-sm text-white truncate max-w-xs">
                                      {file.name}
                                    </span>
                                    <span className="text-xs text-gray-500">
                                      ({(file.size / 1024 / 1024).toFixed(2)} MB)
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => removeDocument(index)}
                                    className="text-gray-400 hover:text-red-400 transition-colors"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Action Buttons */}
                          <div className="mt-8 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2 text-blue-400">
                              <Upload className="h-4 w-4" />
                              <span className="text-xs">Help Center</span>
                            </div>
                            <div className="flex gap-3">
                              <Button
                                variant="outline"
                                onClick={handleCancelUpload}
                                className="px-6 border-gray-600 text-gray-300 hover:bg-gray-800"
                              >
                                Cancel
                              </Button>
                              <Button
                                onClick={handleProcessWithDocuments}
                                disabled={isProcessingDocs}
                                className="px-6 bg-blue-600 hover:bg-blue-700 text-white"
                              >
                                {isProcessingDocs ? 'Processing...' : 'Submit'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {isAssigningAgent && (
                        <div className="relative border border-gray-300 rounded-lg p-8 flex flex-col items-center justify-center min-h-[400px] max-w-lg mx-auto overflow-hidden shadow-2xl">
                          {/* Gradient background */}
                          <div className="absolute inset-0 bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 opacity-90"></div>
                          <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-blue-800/20 to-purple-800/30"></div>
                          
                          {/* Content */}
                          <div className="relative z-10 flex flex-col items-center justify-center">
                            <Jelly
                              size="40"
                              speed="0.9"
                              color="white" 
                            />
                            
                            {/* Random message display */}
                            <div className="mt-4 text-center">
                              <div className="text-sm text-white/90 font-mono min-h-[20px] flex items-center justify-center">
                                {currentMessage}
                                {isTypingMessage && <span className="animate-pulse ml-1">|</span>}
                              </div>
                            </div>
                          </div>
                          
                        </div>
                      )}

                      {agentResult && !isAssigningAgent && (
                        <CardContainer className="inter-var" containerClassName="py-4 overflow-visible">
                          <CardBody className="bg-white relative group/card hover:shadow-2xl hover:shadow-blue-500/[0.3] hover:scale-[1.02] hover:-translate-y-1 border-gray-200 w-auto max-w-4xl mx-auto h-auto rounded-lg p-6 border shadow-lg transition-all duration-300 cursor-default overflow-visible">
                            <CardItem
                              translateZ="50"
                              className="font-medium text-lg mb-4 text-gray-800 flex items-center justify-between"
                            >
                              <div className="flex items-center">
                                <span className="mr-2">✍️</span>
                                Essay Response
                              </div>
                              <div className="flex items-center gap-2">
                                {isEditingEssay ? (
                                  <>
                                    <div className="flex flex-col items-end text-xs">
                                      <span className="text-gray-600">
                                        {getWordCount(editedEssay)} words
                                      </span>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={handleSaveEssay}
                                      disabled={!hasUnsavedChanges}
                                      className="bg-gray-100 hover:bg-gray-200 border-gray-300 cursor-pointer transition-colors duration-200"
                                    >
                                      <Save className="h-4 w-4 mr-1" />
                                      Save
                                    </Button>
                                  </>
                                ) : (
                                  <div className="flex flex-col items-end text-xs">
                                    <span className="text-gray-600">
                                      {getWordCount(displayedEssay || agentResult || '')} words
                                    </span>
                                  </div>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={handleLoadToGoogleDocs}
                                  className="bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-700 cursor-pointer transition-colors duration-200"
                                >
                                  <GoogleDocs className="h-4 w-4 mr-1" />
                                  Google Docs
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={handleRegenerateEssay}
                                  className="bg-purple-50 hover:bg-purple-100 border-purple-300 text-purple-700 cursor-pointer transition-colors duration-200"
                                >
                                  <RefreshCw className="h-4 w-4 mr-1" />
                                  Regenerate
                                </Button>
                              </div>
                            </CardItem>
                            
                            {/* Tone Adjustment Slider */}
                            <div className="mt-4 mb-6">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs text-gray-600">
                                  <span className="font-medium">Informal</span>
                                  <span className="font-semibold text-sm text-gray-700">Writing Tone</span>
                                  <span className="font-medium">Professional</span>
                                </div>
                                <div className="relative pt-1 pb-1">
                                  <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={toneValue}
                                    onChange={(e) => {
                                      const newValue = Number(e.target.value);
                                      setToneValue(newValue);
                                    }}
                                    onMouseUp={(e) => {
                                      const newValue = Number((e.target as HTMLInputElement).value);
                                      handleToneAdjustment(newValue);
                                    }}
                                    onTouchEnd={(e) => {
                                      const newValue = Number((e.target as HTMLInputElement).value);
                                      handleToneAdjustment(newValue);
                                    }}
                                    disabled={isAdjustingTone || isEditingEssay}
                                    className="w-full h-2 bg-gradient-to-r from-blue-200 via-gray-200 to-purple-200 rounded-lg appearance-none cursor-pointer 
                                    [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 
                                    [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gray-700 [&::-webkit-slider-thumb]:cursor-grab
                                    [&::-webkit-slider-thumb]:hover:bg-gray-800 [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-webkit-slider-thumb]:transition-all
                                    [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:hover:shadow-lg
                                    [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full 
                                    [&::-moz-range-thumb]:bg-gray-700 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:border-0
                                    [&::-moz-range-thumb]:hover:bg-gray-800 [&::-moz-range-thumb]:active:cursor-grabbing [&::-moz-range-thumb]:transition-all
                                    [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:hover:shadow-lg
                                    disabled:opacity-50 disabled:cursor-not-allowed"
                                  />
                                </div>
                                {isAdjustingTone && (
                                  <div className="text-xs text-center text-gray-600 flex items-center justify-center gap-2">
                                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-gray-600"></div>
                                    <span>Adjusting tone...</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            
                            <CardItem
                              translateZ="60"
                              className="relative overflow-visible"
                            >
                              {isAdjustingTone ? (
                                <div className="relative border border-gray-300 rounded-lg p-8 flex flex-col items-center justify-center min-h-[400px] overflow-hidden shadow-2xl">
                                  {/* Gradient background */}
                                  <div className="absolute inset-0 bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 opacity-90"></div>
                                  <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-blue-800/20 to-purple-800/30"></div>
                                  
                                  {/* Content */}
                                  <div className="relative z-10 flex flex-col items-center justify-center">
                                    <Jelly
                                      size="40"
                                      speed="0.9"
                                      color="white" 
                                    />
                                    
                                    <div className="mt-4 text-center">
                                      <div className="text-sm text-white/90 font-mono">
                                        Rewriting with {toneValue < 33 ? 'informal' : toneValue > 66 ? 'professional' : 'balanced'} tone...
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ) : isEditingEssay ? (
                                <textarea
                                  value={editedEssay}
                                  onChange={handleEssayChange}
                                  className="w-full min-h-[500px] p-4 border border-gray-300 bg-gray-50 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm text-gray-700 whitespace-pre-wrap leading-relaxed overflow-auto"
                                  placeholder="Edit your essay here..."
                                  style={{ height: 'auto', minHeight: '500px' }}
                                />
                              ) : (
                                 <div
                                   className={`text-sm text-gray-700 whitespace-pre-wrap leading-relaxed p-4 rounded-lg transition-all duration-200 overflow-visible min-h-[500px] ${
                                     !isTypingEssay ? 'hover:bg-gray-50 hover:cursor-text hover:border hover:border-gray-300 hover:shadow-md hover:scale-[1.01]' : ''
                                   }`}
                                   onClick={handleEssayClick}
                                   title={!isTypingEssay ? "Click to edit" : ""}
                                 >
                                  {isTypingEssay || displayedEssay ? displayedEssay : agentResult}
                                  {(isTypingEssay || (displayedEssay && displayedEssay.length < agentResult.length)) && <span className="animate-pulse text-blue-500 ml-1">|</span>}
                                </div>
                              )}
                            </CardItem>
                            
                            {/* Resources Used Section */}
                            {agentMetadata?.resourcesUsed && agentMetadata.resourcesUsed.length > 0 && (
                              <CardItem translateZ="50" className="mt-6 pt-4 border-t border-gray-200">
                                <div className="text-sm">
                                  <p className="font-semibold text-gray-800 mb-3">📚 Resources Referenced:</p>
                                  <div className="space-y-2">
                                    {agentMetadata.resourcesUsed.map((resource: any, index: number) => (
                                      <div key={index} className="flex items-start gap-2 p-2 bg-gray-50 rounded hover:bg-gray-100 transition-colors">
                                        <span className="text-gray-500 font-mono text-xs mt-0.5">{index + 1}.</span>
                                        <div className="flex-1">
                                          <p className="text-gray-700 font-medium">{resource.name}</p>
                                          {resource.url && (
                                            <a 
                                              href={resource.url} 
                                              target="_blank" 
                                              rel="noopener noreferrer"
                                              className="text-blue-600 hover:text-blue-800 text-xs underline"
                                            >
                                              View Resource →
                                            </a>
                                          )}
                                          <span className="text-xs text-gray-500 ml-2">({resource.type})</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </CardItem>
                            )}
                          </CardBody>
                        </CardContainer>
                      )}

                    </div>

                    {/* Grading Rubric Card */}
                    {assignment.description && (() => {
                      const { grading } = parseAssignmentContent(assignment.description);
                      return (
                        <>
                          {grading && (
                            <div className="bg-gray-50 border border-gray-200 rounded-lg mt-6">
                              <h5 
                                className="font-medium text-sm text-gray-800 flex items-center cursor-pointer hover:text-gray-900 transition-colors px-4 py-2"
                                onClick={() => setIsRubricExpanded(!isRubricExpanded)}
                              >
                                <span className="mr-2">📊</span>
                                Grading Rubric
                                {isRubricExpanded ? (
                                  <ChevronUp className="ml-auto h-4 w-4" />
                                ) : (
                                  <ChevronDown className="ml-auto h-4 w-4" />
                                )}
                              </h5>
                              <AnimatePresence>
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ 
                                    height: isRubricExpanded ? "auto" : 0, 
                                    opacity: isRubricExpanded ? 1 : 0 
                                  }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div 
                                    className="text-sm text-gray-700 prose prose-sm max-w-none px-4 pb-4"
                                    dangerouslySetInnerHTML={{ 
                                      __html: grading
                                    }}
                                  />
                                </motion.div>
                              </AnimatePresence>
                            </div>
                          )}
                        </>
                      );
                    })()}

                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </CardContent>
      </Card>

      {/* Regenerate Confirmation Modal */}
      {showRegenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <GlassCard
            shadowMode={true}
            cornerRadius={16}
            className="max-w-md mx-auto"
          >
            <div className="p-8">
              <h3 className="text-xl font-bold mb-4 text-gray-900">Regenerate Essay</h3>
              <p className="text-gray-700 mb-6">
                Are you sure you want to regenerate this essay? This will replace your current work and start from scratch.
              </p>
              <div className="flex gap-3 justify-end">
                <Button
                  onClick={cancelRegenerateEssay}
                  variant="outline"
                  className="px-6 border-gray-300 text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </Button>
                <Button
                  onClick={confirmRegenerateEssay}
                  className="px-6 bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  OK
                </Button>
              </div>
            </div>
          </GlassCard>
        </div>
      )}
    </motion.div>
  );
}
