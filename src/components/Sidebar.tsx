import React, { useState, useMemo } from 'react';
import { useSortable, arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { ImageItem } from '../types';
import { Image as ImageIcon, GripVertical, Trash2, Edit2, Download, CheckSquare, Square, Upload, X, Zap, Loader2, Hash, Type, Check } from 'lucide-react';
import JSZip from 'jszip';
import FileSaver from 'file-saver';

interface SidebarProps {
  images: ImageItem[];
  selectedImageId: string | null;
  onSelectImage: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onUpload: () => void;
  setImages: React.Dispatch<React.SetStateAction<ImageItem[]>>;
  isResizeEnabled: boolean;
  setIsResizeEnabled: (val: boolean) => void;
  globalWidth: number;
  setGlobalWidth: (val: number) => void;
  renderImageToBlob: (img: ImageItem) => Promise<Blob>;
}

const SortableImageItem: React.FC<{
  item: ImageItem;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  isCheckable?: boolean;
  isChecked?: boolean;
  onCheck?: (id: string) => void;
  onSingleExport: (img: ImageItem) => void;
}> = ({ item, isSelected, onSelect, onRename, onDelete, isCheckable, isChecked, onCheck, onSingleExport }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const [isEditing, setIsEditing] = useState(false);
  const [tempName, setTempName] = useState(item.name);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 'auto',
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style}
      className={`group flex items-center gap-2 p-2 rounded-lg mb-1 transition-all border ${
        isSelected ? 'bg-blue-50 border-blue-200 shadow-sm' : 'hover:bg-slate-50 border-transparent'
      } ${isDragging ? 'opacity-50' : ''}`}
      onClick={() => onSelect(item.id)}
    >
      <div {...attributes} {...listeners} className="cursor-grab p-1 text-slate-300 hover:text-slate-500 flex-shrink-0">
        <GripVertical size={14} />
      </div>

      {isCheckable && (
        <div 
          onClick={(e) => { e.stopPropagation(); onCheck?.(item.id); }}
          className={`w-5 h-5 rounded border-2 flex items-center justify-center cursor-pointer transition-all flex-shrink-0 mr-2 ${
            isChecked 
              ? 'bg-blue-600 border-blue-600 shadow-inner' 
              : 'bg-white border-slate-300 hover:border-blue-400'
          }`}
        >
          {isChecked && <Check size={14} className="text-white" strokeWidth={4} />}
        </div>
      )}

      <div className="w-10 h-10 rounded bg-slate-200 overflow-hidden flex-shrink-0 border border-slate-100">
        <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
      </div>

      <div className="flex-1 min-w-0 ml-1">
        {isEditing ? (
          <input 
            autoFocus
            className="w-full text-xs font-medium bg-white border border-blue-400 px-1 py-0.5 rounded outline-none"
            value={tempName}
            onChange={(e) => setTempName(e.target.value)}
            onBlur={() => { setIsEditing(false); onRename(item.id, tempName); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { setIsEditing(false); onRename(item.id, tempName); } }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div>
            <p className="text-xs font-medium truncate text-slate-700">{item.name}</p>
            <p className="text-[9px] text-slate-400 font-bold uppercase">{Math.round(item.width)} x {Math.round(item.height)}</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={(e) => { e.stopPropagation(); onSingleExport(item); }} className="p-1 text-slate-400 hover:text-green-600" title="导出此图">
          <Download size={14} />
        </button>
        <button onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} className="p-1 text-slate-400 hover:text-blue-500">
          <Edit2 size={14} />
        </button>
        <button onClick={(e) => { e.stopPropagation(); onDelete(item.id); }} className="p-1 text-slate-400 hover:text-red-500">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};

const Sidebar: React.FC<SidebarProps> = ({ 
  images, 
  selectedImageId, 
  onSelectImage, 
  onRename, 
  onDelete, 
  onUpload,
  setImages,
  isResizeEnabled,
  setIsResizeEnabled,
  globalWidth,
  setGlobalWidth,
  renderImageToBlob
}) => {
  const [selectedForExport, setSelectedForExport] = useState<Set<string>>(new Set());
  const [isExportingMode, setIsExportingMode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // 重命名弹窗状态
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renamePrefix, setRenamePrefix] = useState('图片');
  const [renameStartNum, setRenameStartNum] = useState(1);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = images.findIndex((img) => img.id === active.id);
      const newIndex = images.findIndex((img) => img.id === over.id);
      setImages(arrayMove(images, oldIndex, newIndex));
    }
  };

  const toggleCheck = (id: string) => {
    const next = new Set(selectedForExport);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedForExport(next);
  };

  const toggleAll = () => {
    if (selectedForExport.size === images.length) {
      setSelectedForExport(new Set());
    } else {
      setSelectedForExport(new Set(images.map(i => i.id)));
    }
  };

  // 确认执行批量重命名
  const handleConfirmRename = () => {
    if (!renamePrefix.trim()) return;
    
    let counter = renameStartNum;
    setImages(prev => prev.map((img) => {
      if (selectedForExport.has(img.id)) {
        const dotIndex = img.name.lastIndexOf('.');
        const ext = dotIndex !== -1 ? img.name.substring(dotIndex) : '';
        const paddedNum = String(counter++).padStart(2, '0');
        return { ...img, name: `${renamePrefix}_${paddedNum}${ext}` };
      }
      return img;
    }));
    setIsRenameModalOpen(false);
  };

  const handleSingleExport = async (img: ImageItem) => {
    setIsProcessing(true);
    try {
      const blob = await renderImageToBlob(img);
      const dotIndex = img.name.lastIndexOf('.');
      const nameWithoutExt = dotIndex !== -1 ? img.name.substring(0, dotIndex) : img.name;
      const filename = `${nameWithoutExt}.png`;
      FileSaver.saveAs(blob, filename);
    } catch (e) {
      console.error(e);
      alert('导出失败');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBatchExport = async () => {
    if (selectedForExport.size === 0) {
      alert('请先选择要导出的图片');
      return;
    }
    
    setIsProcessing(true);
    const zip = new JSZip();
    
    try {
      const selectedImages = images.filter(img => selectedForExport.has(img.id));
      for (const img of selectedImages) {
        const blob = await renderImageToBlob(img);
        const dotIndex = img.name.lastIndexOf('.');
        const nameWithoutExt = dotIndex !== -1 ? img.name.substring(0, dotIndex) : img.name;
        zip.file(`${nameWithoutExt}.png`, blob);
      }
      
      const content = await zip.generateAsync({ type: 'blob' });
      FileSaver.saveAs(content, `PicMark_Export_${new Date().getTime()}.zip`);
      setIsExportingMode(false);
      setSelectedForExport(new Set());
    } catch (e) {
      console.error(e);
      alert('导出失败');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-80 h-full bg-white border-r border-slate-200 flex flex-col shadow-xl z-20">
      <div className="p-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <div className="bg-blue-600 p-1.5 rounded-lg text-white">
               <ImageIcon size={18} />
            </div>
            PicMark
          </h1>
          <button 
            onClick={onUpload}
            className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg flex items-center gap-2 transition-all shadow-lg shadow-blue-200"
          >
            <Upload size={16} />
            <span className="text-sm font-bold">上传图片</span>
          </button>
        </div>
        
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Zap size={14} className={isResizeEnabled ? 'text-blue-600' : 'text-slate-400'} />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">统一全部图片尺寸</span>
            </div>
            <button 
              onClick={() => setIsResizeEnabled(!isResizeEnabled)}
              className={`w-10 h-5 rounded-full relative transition-colors duration-200 outline-none flex items-center p-0.5 ${isResizeEnabled ? 'bg-blue-600' : 'bg-slate-300'}`}
            >
              <div className={`w-4 h-4 bg-white rounded-full transition-transform duration-200 shadow-sm ${isResizeEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {isResizeEnabled && (
            <div className="space-y-3 animate-in fade-in slide-in-from-top-1">
              <div className="flex items-center gap-3">
                <input 
                  type="range" 
                  min="200" 
                  max="4000" 
                  step="10"
                  value={globalWidth}
                  onChange={(e) => setGlobalWidth(parseInt(e.target.value))}
                  className="flex-1 h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex items-center bg-slate-50 border rounded-md px-2 py-1">
                  <input 
                    type="number"
                    value={globalWidth}
                    onChange={(e) => setGlobalWidth(Math.max(10, parseInt(e.target.value) || 0))}
                    className="w-12 bg-transparent text-[11px] font-bold text-center outline-none"
                  />
                  <span className="text-[10px] text-slate-400 font-bold ml-1">PX</span>
                </div>
              </div>
              <p className="text-[9px] text-slate-400 leading-tight">所有图片及标注将根据指定宽度等比例实时缩放。</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 bg-white no-scrollbar">
        {images.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-300 space-y-4 px-10 text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center border-2 border-dashed border-slate-200">
               <ImageIcon size={32} className="opacity-20" />
            </div>
            <p className="text-xs font-medium leading-relaxed">拖入图片或点击上传按钮开始</p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={images.map(i => i.id)} strategy={verticalListSortingStrategy}>
              {images.map((item) => (
                <SortableImageItem 
                  key={item.id} 
                  item={item} 
                  isSelected={selectedImageId === item.id}
                  onSelect={onSelectImage}
                  onRename={onRename}
                  onDelete={onDelete}
                  isCheckable={isExportingMode}
                  isChecked={selectedForExport.has(item.id)}
                  onCheck={toggleCheck}
                  onSingleExport={handleSingleExport}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="p-4 border-t border-slate-100 bg-slate-50 relative">
        {isProcessing && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-30 flex items-center justify-center rounded-t-xl gap-2 text-blue-600 font-bold text-sm">
            <Loader2 size={18} className="animate-spin" />
            正在处理...
          </div>
        )}
        {isExportingMode ? (
          <div className="space-y-4 animate-in slide-in-from-bottom-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">
              <span>已选 {selectedForExport.size} 张</span>
              <button onClick={toggleAll} className="text-blue-600 hover:underline">
                {selectedForExport.size === images.length ? '取消全选' : '全选'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button 
                onClick={() => setIsRenameModalOpen(true)}
                disabled={selectedForExport.size === 0}
                className="bg-white border border-slate-200 text-slate-700 py-2.5 rounded-xl text-xs font-bold hover:bg-white hover:border-slate-300 flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50"
              >
                <Edit2 size={14} /> 批量重命名
              </button>
              <button 
                onClick={handleBatchExport}
                className="bg-slate-900 text-white py-2.5 rounded-xl text-xs font-bold hover:bg-black flex items-center justify-center gap-2 shadow-lg shadow-slate-200 transition-all"
              >
                <Download size={14} /> 打包导出
              </button>
            </div>
            <button 
              onClick={() => { setIsExportingMode(false); setSelectedForExport(new Set()); }}
              className="w-full text-slate-400 py-1 text-[10px] font-bold uppercase hover:text-slate-600 flex items-center justify-center gap-1"
            >
              <X size={12} /> 取消选择
            </button>
          </div>
        ) : (
          <button 
            disabled={images.length === 0}
            onClick={() => setIsExportingMode(true)}
            className="w-full bg-white border border-slate-200 text-slate-800 py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm hover:shadow-md hover:border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed group"
          >
            <Download size={18} className="text-slate-400 group-hover:text-blue-600 transition-colors" />
            <span className="font-bold text-sm">批量选择与打包</span>
          </button>
        )}
      </div>

      {/* 批量重命名弹窗 */}
      {isRenameModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
            <div className="p-5 border-b flex items-center justify-between">
              <h3 className="font-black text-slate-800 flex items-center gap-2">
                <Edit2 size={18} className="text-blue-600" />
                批量重命名配置
              </h3>
              <button onClick={() => setIsRenameModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 mb-1 block">命名前缀</label>
                <div className="relative">
                   <Type size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" />
                   <input 
                    type="text"
                    value={renamePrefix}
                    onChange={(e) => setRenamePrefix(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-100 rounded-lg pl-9 pr-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                    placeholder="输入前缀..."
                   />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 mb-1 block">起始序号</label>
                <div className="relative">
                   <Hash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" />
                   <input 
                    type="number"
                    value={renameStartNum}
                    onChange={(e) => setRenameStartNum(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-lg pl-9 pr-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                   />
                </div>
              </div>
              
              <div className="bg-blue-50 rounded-xl p-3">
                <p className="text-[10px] font-bold text-blue-400 uppercase mb-1">重命名效果预览</p>
                <p className="text-xs font-mono text-blue-700 truncate">
                  {renamePrefix}_{String(renameStartNum).padStart(2, '0')}.png
                </p>
                <p className="text-[9px] text-blue-400 mt-1 italic">* 自动补零并保留原文件扩展名</p>
              </div>
            </div>
            <div className="p-4 bg-slate-50 flex gap-2">
              <button 
                onClick={() => setIsRenameModalOpen(false)}
                className="flex-1 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-lg transition-all"
              >
                取消
              </button>
              <button 
                onClick={handleConfirmRename}
                className="flex-[2] py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-lg shadow-blue-100 transition-all"
              >
                执行重命名 ({selectedForExport.size} 项)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sidebar;