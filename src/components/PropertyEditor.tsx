
import React from 'react';
import { Annotation } from '../types';

interface PropertyEditorProps {
  selectedAnnotation: Annotation;
  onUpdate: (updates: Partial<Annotation>) => void;
  onDelete: () => void;
  position: { x: number; y: number };
}

const colors = ['#ff4d4f', '#52c41a', '#1890ff', '#fadb14', '#000000', '#ffffff'];

const PropertyEditor: React.FC<PropertyEditorProps> = ({ selectedAnnotation, onUpdate, onDelete, position }) => {
  return (
    <div 
      className="fixed z-50 bg-white shadow-2xl rounded-xl p-3 border border-slate-200 flex flex-col gap-3 min-w-[200px]"
      style={{ left: position.x + 20, top: position.y }}
    >
      <div className="flex items-center justify-between border-b pb-2">
        <span className="text-xs font-bold text-slate-500 uppercase">属性设置</span>
        <button onClick={onDelete} className="text-red-500 text-xs hover:underline">删除标注</button>
      </div>

      {selectedAnnotation.type !== 'blur' && (
        <div>
          <label className="text-[10px] text-slate-400 block mb-1">填充/描边颜色</label>
          <div className="flex gap-1 flex-wrap">
            {colors.map(c => (
              <button 
                key={c}
                onClick={() => onUpdate({ color: c })}
                className={`w-5 h-5 rounded-full border border-slate-200 ${selectedAnnotation.color === c ? 'ring-2 ring-blue-500 ring-offset-1' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="text-[10px] text-slate-400 block mb-1">线条粗细 / 大小</label>
        <input 
          type="range" min="1" max="40" 
          value={selectedAnnotation.strokeWidth || 3}
          onChange={(e) => onUpdate({ strokeWidth: parseInt(e.target.value) })}
          className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
        />
      </div>

      {selectedAnnotation.type === 'text' && (
        <div>
          <label className="text-[10px] text-slate-400 block mb-1">文字内容</label>
          <input 
            className="w-full text-sm border p-1 rounded"
            value={selectedAnnotation.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
          />
        </div>
      )}
    </div>
  );
};

export default PropertyEditor;
