"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";
export function useDiningWords(){const { t, toggle, language } = useDisplayLanguage();return { word:t, toggle, language };}
