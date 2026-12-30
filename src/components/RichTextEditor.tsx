"use client";

import { useTranslation } from '@/i18n/client';
import React, { useRef, useEffect, useState } from 'react';
import { mergeCells, selectedRectangle, splitCell } from '@/lib/memo-table';
import { Baseline, Highlighter, IndentIncrease, Table2, TableCellsMerge, TableCellsSplit, Bold, Italic, Underline, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify } from 'lucide-react';

const textColors = ['#111827', '#475569', '#dc2626', '#c2410c', '#15803d', '#0f766e', '#2563eb', '#4338ca', '#9333ea', '#be185d'];
const highlightColors = ['#fef08a', '#fde68a', '#fed7aa', '#fecaca', '#fbcfe8', '#e9d5ff', '#bfdbfe', '#a5f3fc', '#99f6e4', '#bbf7d0'];
const tool = 'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 font-medium hover:bg-gray-200 aria-pressed:bg-blue-100 aria-pressed:text-blue-800 disabled:opacity-40 dark:hover:bg-slate-700';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function RichTextEditor({ value, onChange, disabled }: RichTextEditorProps) {
  const tr = useTranslation();
  const editorRef = useRef<HTMLDivElement>(null);
  const [initialMarkup] = useState(() => ({ __html: value }));

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      // Only update if not currently focused to prevent cursor jumping
      if (document.activeElement !== editorRef.current) {
        editorRef.current.innerHTML = value;
      }
    }
  }, [value]);

  const handleInput = () => {
    if (editorRef.current && !editorRef.current.querySelector('[data-memo-picked]')) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const execCommand = (command: string, value: string = '') => {
    if (disabled || picking) return;
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    handleInput();
  };

  const [palette, setPalette] = useState<'foreColor' | 'hiliteColor' | null>(null);
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState('');
  const firstCell = useRef<HTMLTableCellElement | null>(null);
  const selection = useRef<ReturnType<typeof selectedRectangle>>(null);

  function cellAt(node: Node | null | undefined) {
    const element = node instanceof Element ? node : node?.parentElement;
    const cell = element?.closest('td,th');
    return cell instanceof HTMLTableCellElement && editorRef.current?.contains(cell) ? cell : null;
  }

  function clearCells() {
    editorRef.current?.querySelectorAll('[data-memo-picked]').forEach(el => el.removeAttribute('data-memo-picked'));
    firstCell.current = null;
    selection.current = null;
    setNotice('');
  }

  function pickCell(cell: HTMLTableCellElement) {
    const start = firstCell.current ?? cell;
    const rect = selectedRectangle(start, cell);
    if (!rect) {
      clearCells();
      setNotice('เลือกเซลล์ในตารางเดียวกันโดยให้ครอบคลุมเซลล์ที่ผสานไว้ทั้งหมด');
      return;
    }
    clearCells();
    firstCell.current = start;
    selection.current = rect;
    rect.cells.forEach(el => el.setAttribute('data-memo-picked', ''));
  }

  function finishTableEdit(cell: HTMLTableCellElement) {
    clearCells();
    setPicking(false);
    handleInput();
    requestAnimationFrame(() => {
      editorRef.current?.focus();
      window.getSelection()?.collapse(cell, 0);
    });
  }

  function mergeSelection() {
    const range = window.getSelection();
    const start = cellAt(range?.anchorNode);
    const end = cellAt(range?.focusNode);
    const rect = picking ? selection.current : start && end ? selectedRectangle(start, end) : null;
    if (!rect || rect.cells.length < 2) {
      setPalette(null);
      setNotice('เลือกเซลล์เริ่มต้นและเซลล์สุดท้ายก่อนผสาน');
      setPicking(true);
      return;
    }
    clearCells();
    finishTableEdit(mergeCells(rect));
  }

  function splitSelection() {
    const cell = picking ? firstCell.current : cellAt(window.getSelection()?.anchorNode);
    if (!cell || !splitCell(cell)) {
      setNotice('คลิกเซลล์ที่ผสานไว้ก่อนแยกเซลล์');
      return;
    }
    finishTableEdit(cell);
  }

  function applyColor(color: string) {
    if (!palette) return;
    editorRef.current?.focus();
    const previous = document.queryCommandState('styleWithCSS');
    document.execCommand('styleWithCSS', false, 'true');
    execCommand(palette, color);
    document.execCommand('styleWithCSS', false, String(previous));
    setPalette(null);
  }

  const indent = () => {
    editorRef.current?.focus();
    execCommand('insertText', '\u00a0'.repeat(4));
  };

  const insertTable = () => {
    if (disabled) return;
    const rowsInput = window.prompt(tr("จำนวนแถว (1–50)"), '3');
    if (rowsInput === null) return;
    const columnsInput = window.prompt(tr("จำนวนคอลัมน์ (1–12)"), '3');
    if (columnsInput === null) return;
    const rows = Number(rowsInput);
    const columns = Number(columnsInput);
    if (!Number.isInteger(rows) || rows < 1 || rows > 50 || !Number.isInteger(columns) || columns < 1 || columns > 12) {
      window.alert(tr("กรุณาระบุจำนวนแถว 1–50 และจำนวนคอลัมน์ 1–12"));
      return;
    }
    editorRef.current?.focus();
    const cell = '<td style="border:1px solid #64748b;padding:6px;min-width:40px"><br></td>';
    execCommand('insertHTML', `<table style="border-collapse:collapse;width:100%"><tbody>${Array.from({ length: rows }, () => `<tr>${cell.repeat(columns)}</tr>`).join('')}</tbody></table><p><br></p>`);
  };

  return (
    <div className={`border border-gray-300 dark:border-slate-600 rounded-lg overflow-hidden ${disabled ? 'opacity-70 pointer-events-none' : ''}`}>
      <div onMouseDown={event => event.preventDefault()} className="bg-gray-50 dark:bg-slate-800 border-b border-gray-300 dark:border-slate-600 p-2 flex flex-wrap gap-1">
        <button type="button" onClick={() => execCommand('bold')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Bold")}>
          <Bold size={16} />
        </button>
        <button type="button" onClick={() => execCommand('italic')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Italic")}>
          <Italic size={16} />
        </button>
        <button type="button" onClick={() => execCommand('underline')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Underline")}>
          <Underline size={16} />
        </button>
        <div className="w-px h-6 bg-gray-300 dark:bg-slate-600 mx-1 self-center"></div>
        <button type="button" onClick={() => execCommand('insertUnorderedList')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Bullet List")}>
          <List size={16} />
        </button>
        <button type="button" onClick={() => execCommand('insertOrderedList')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Numbered List")}>
          <ListOrdered size={16} />
        </button>
        <div className="w-px h-6 bg-gray-300 dark:bg-slate-600 mx-1 self-center"></div>
        <button type="button" onClick={() => execCommand('justifyLeft')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Align Left")}>
          <AlignLeft size={16} />
        </button>
        <button type="button" onClick={() => execCommand('justifyCenter')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Align Center")}>
          <AlignCenter size={16} />
        </button>
        <button type="button" onClick={() => execCommand('justifyRight')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Align Right")}>
          <AlignRight size={16} />
        </button>
        <button type="button" onClick={() => execCommand('justifyFull')} className="p-1.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded text-gray-700 dark:text-gray-300" title={tr("Justify")}>
          <AlignJustify size={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-300 bg-gray-50 p-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        onMouseDown={event => event.preventDefault()}>
        <button type="button" className={tool} onClick={insertTable} disabled={picking || disabled}><Table2 size={16}/>{tr('เพิ่มตาราง')}</button>
        <button type="button" className={tool} aria-pressed={picking} onClick={() => {
          clearCells(); setPicking(!picking); setPalette(null);
        }}>{picking ? tr('ยกเลิกการเลือก') : tr('เลือกเซลล์')}</button>
        <button type="button" className={tool} onClick={mergeSelection}><TableCellsMerge size={16}/>{tr('ผสานเซลล์')}</button>
        <button type="button" className={tool} onClick={splitSelection}><TableCellsSplit size={16}/>{tr('แยกเซลล์')}</button>
        <button type="button" className={tool} disabled={picking} onClick={indent} title="Tab"><IndentIncrease size={16}/>{tr('ย่อหน้า')}</button>
        {(['foreColor', 'hiliteColor'] as const).map(type => (
          <button key={type} type="button" className={tool} aria-pressed={palette === type} disabled={picking}
            onClick={() => setPalette(palette === type ? null : type)}>
            {type === 'foreColor' ? <Baseline size={16}/> : <Highlighter size={16}/>}
            {tr(type === 'foreColor' ? 'สีตัวอักษร' : 'ไฮไลท์')}
          </button>
        ))}
        {palette && <div className="flex w-full flex-wrap items-center gap-2 pt-1">
          {(palette === 'foreColor' ? textColors : highlightColors).map(color => (
            <button type="button" key={color} aria-label={color} title={color} onClick={() => applyColor(color)}
              className="size-6 rounded-md border border-slate-400/40 hover:ring-2 hover:ring-blue-500" style={{ backgroundColor: color }}/>
          ))}
          <button type="button" className={tool} onClick={() => applyColor(palette === 'foreColor' ? '#000000' : 'transparent')}>
            {tr(palette === 'foreColor' ? 'สีดำ' : 'ล้างไฮไลท์')}
          </button>
        </div>}
        {(picking || notice) && <p className="w-full px-2 pt-1 text-xs font-medium text-blue-700 dark:text-blue-300" role="status">
          {tr(notice || 'คลิกเซลล์เริ่มต้นและเซลล์สุดท้ายของพื้นที่สี่เหลี่ยม แล้วกดผสานเซลล์')}
        </p>}
      </div>
      <div
        ref={editorRef}
        onKeyDown={event => {
          if (!disabled && !picking && event.key === 'Tab' && !event.shiftKey && !cellAt(window.getSelection()?.anchorNode)) {
            event.preventDefault();
            indent();
          }
        }}
        onMouseDown={event => {
          if (picking) event.preventDefault();
          setNotice('');
          setPalette(null);
        }}
        onClick={event => {
          if (!picking) return;
          event.preventDefault();
          const cell = cellAt(event.target as Node);
          if (cell) pickCell(cell);
        }}
        contentEditable={!disabled && !picking}
        suppressContentEditableWarning
        onInput={handleInput}
        onBlur={handleInput}
        className="memo-rich-text-editor min-h-[300px] p-4 bg-white dark:bg-slate-900 focus:outline-none prose max-w-none dark:prose-invert"
        style={{ whiteSpace: 'pre-wrap' }}
        dangerouslySetInnerHTML={initialMarkup}
      />
    </div>
  );
}
