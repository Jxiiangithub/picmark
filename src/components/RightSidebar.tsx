import React from 'react';
import { ImageItem, Annotation } from '../types';
import { Layers, Trash2, Ghost, Square, ArrowUpRight, Type, GripVertical, Minus, Circle, Triangle, Shapes, EyeOff } from 'lucide-react';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface RightSidebarProps {
  currentImage: ImageItem | null;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string) => void;
  onUpdateAnnotations: (anns: Annotation[]) => void;
  onDeleteAnnotation: (id: string) => void;
}

const AnnotationItem = ({ ann, isSelected, onSelect, onDelete }: any) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: ann.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 50 : 0 };

  const getIcon = () => {
    switch(ann.type) {
      case 'rect': return <Square size={14} />;
      case 'circle': return <Circle size={14} />;
      case 'triangle': return <Triangle size={14} />;
      case 'line': return <Minus size={14} />;
      case 'arrow': return <ArrowUpRight size={14} />;
      case 'text': return <Type size={14} />;
      case 'blur': return <Ghost size={14} />;
      default: return <Layers size={14} />;
    }
  };

  const getLabel = () => {
    if(ann.type === 'text') return ann.text || '未命名文字';
    if(ann.type === 'blur') return ann.blurType === 'pixelate' ? '马赛克区域' : '模糊区域';
    const labels: Record<string, string> = {
      rect: '矩形',
      circle: '圆形',
      triangle: '三角形',
      line: '直线',
      arrow: '箭头'
    };
    return `${labels[ann.type] || '形状'} 标注`;
  };

  return (
    <div 
      ref={setNodeRef} style={style}
      className={`group flex items-center gap-2 p-3 rounded-xl mb-1.5 border transition-all cursor-pointer ${
        isSelected ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-100' : 'bg-white border-slate-100 hover:border-blue-200'
      } ${isDragging ? 'opacity-50' : ''}`}
      onClick={() => onSelect(ann.id)}
    >
      <div {...attributes} {...listeners} className={`cursor-grab ${isSelected ? 'text-blue-200' : 'text-slate-300'}`}>
        <GripVertical size={14} />
      </div>
      <div className={isSelected ? 'text-white' : 'text-blue-500'}>{getIcon()}</div>
      <span className="flex-1 text-xs font-bold truncate">{getLabel()}</span>
      <button 
        onClick={(e) => { e.stopPropagation(); onDelete(ann.id); }}
        className={`opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500 hover:text-white transition-all ${isSelected ? 'text-white' : 'text-slate-400'}`}
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
};

const RightSidebar: React.FC<RightSidebarProps> = ({ currentImage, selectedAnnotationId, onSelectAnnotation, onUpdateAnnotations, onDeleteAnnotation }) => {
  
  // 分类数据：标准矢量与文字
  const standardAnns = React.useMemo(() => 
    currentImage?.annotations.filter(a => a.type !== 'blur') || [], 
    [currentImage?.annotations]
  );

  // 分类数据：模糊与马赛克
  const blurAnns = React.useMemo(() => 
    currentImage?.annotations.filter(a => a.type === 'blur') || [], 
    [currentImage?.annotations]
  );

  const handleDragEndStandard = (event: any) => {
    const { active, over } = event;
    if (active.id !== over.id) {
      const oldIndex = standardAnns.findIndex((a) => a.id === active.id);
      const newIndex = standardAnns.findIndex((a) => a.id === over.id);
      const reorderedStandard = arrayMove(standardAnns, oldIndex, newIndex);
      // 合并回主数组，保持模糊层在最前（底层渲染）
      onUpdateAnnotations([...blurAnns, ...reorderedStandard]);
    }
  };

  const handleDragEndBlur = (event: any) => {
    const { active, over } = event;
    if (active.id !== over.id) {
      const oldIndex = blurAnns.findIndex((a) => a.id === active.id);
      const newIndex = blurAnns.findIndex((a) => a.id === over.id);
      const reorderedBlur = arrayMove(blurAnns, oldIndex, newIndex);
      // 合并回主数组
      onUpdateAnnotations([...reorderedBlur, ...standardAnns]);
    }
  };

  if (!currentImage) {
    return (
      <div className="w-72 h-full bg-white border-l border-slate-200 flex flex-col shadow-2xl z-20 overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/80 backdrop-blur">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Layers size={16} className="text-blue-600" />
            图层管理
          </h2>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-slate-300 px-6 text-center">
          <Layers size={36} className="mb-4 opacity-10" />
          <p className="text-[10px] font-bold uppercase tracking-widest leading-relaxed">请先在左侧库中<br/>选择一张图片</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-72 h-full bg-white border-l border-slate-200 flex flex-col shadow-2xl z-20 overflow-hidden">
      <div className="p-4 border-b border-slate-100 bg-slate-50/80 backdrop-blur">
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Layers size={16} className="text-blue-600" />
          图层管理
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {currentImage.annotations.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-300 px-6 text-center">
            <p className="text-[10px] font-bold uppercase tracking-widest">该图片暂无标注</p>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* 矢量与文字部分 */}
            <div className="p-3">
              <div className="flex items-center gap-2 mb-3 px-1">
                <Shapes size={12} className="text-slate-400" />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">矢量与文字标注</span>
                <span className="ml-auto bg-slate-100 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded-md">{standardAnns.length}</span>
              </div>
              {standardAnns.length > 0 ? (
                <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEndStandard}>
                  <SortableContext items={standardAnns.map(a => a.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-1">
                      {[...standardAnns].reverse().map((ann) => (
                        <AnnotationItem 
                          key={ann.id} 
                          ann={ann} 
                          isSelected={selectedAnnotationId === ann.id}
                          onSelect={onSelectAnnotation}
                          onDelete={onDeleteAnnotation}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="py-8 border-2 border-dashed border-slate-50 rounded-2xl flex items-center justify-center">
                  <span className="text-[9px] font-bold text-slate-300 uppercase">无矢量图层</span>
                </div>
              )}
            </div>

            {/* 分割线 */}
            <div className="mx-4 h-px bg-slate-100" />

            {/* 模糊与马赛克部分 */}
            <div className="p-3 mt-2">
              <div className="flex items-center gap-2 mb-3 px-1">
                <EyeOff size={12} className="text-slate-400" />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">隐私模糊图层</span>
                <span className="ml-auto bg-slate-100 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded-md">{blurAnns.length}</span>
              </div>
              {blurAnns.length > 0 ? (
                <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEndBlur}>
                  <SortableContext items={blurAnns.map(a => a.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-1">
                      {[...blurAnns].reverse().map((ann) => (
                        <AnnotationItem 
                          key={ann.id} 
                          ann={ann} 
                          isSelected={selectedAnnotationId === ann.id}
                          onSelect={onSelectAnnotation}
                          onDelete={onDeleteAnnotation}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="py-8 border-2 border-dashed border-slate-50 rounded-2xl flex items-center justify-center">
                  <span className="text-[9px] font-bold text-slate-300 uppercase">无隐私图层</span>
                </div>
              )}
            </div>
            
            <div className="mt-auto p-4 italic text-[9px] text-slate-300 text-center">
              * 隐私图层将始终在矢量图层下方渲染
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RightSidebar;