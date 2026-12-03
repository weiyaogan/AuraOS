import { UIElement } from './InspectWindowTab';
import { controlTypeColors } from './constants';

export function InspectionTree({ elements }: { elements: UIElement[] }) {
  const renderElement = (element: UIElement, index: number) => {
    return (
      <div key={index} style={{ marginLeft: element.depth * 16 }}>
        <div
          className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#f5f6f2] transition-colors"
          style={{ borderLeft: `2px solid ${controlTypeColors[element.control_type] || '#7d8d82'}` }}
        >
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium text-white"
            style={{ backgroundColor: controlTypeColors[element.control_type] || '#7d8d82' }}
          >
            {element.control_type}
          </span>
          {element.automation_id && (
            <span className="text-[11px] text-[#7d8d82] font-mono">#{element.automation_id}</span>
          )}
          {element.class_name && (
            <span className="text-[11px] text-[#829087] font-mono">{element.class_name}</span>
          )}
          {/* Structure-only mode: Name is not fetched from backend. Show placeholder. */}
          <span className="text-[11px] text-[#a0a8a3] truncate max-w-[200px]">[label hidden]</span>
          {element.bounding_rect && (
            <span className="text-[10px] text-[#7d8d82] font-mono ml-2">
              [{element.bounding_rect.left}, {element.bounding_rect.top}
              {element.bounding_rect.width !== undefined ? ` ${element.bounding_rect.width}x${element.bounding_rect.height}` : ''}]
            </span>
          )}
          {element.is_password && (
            <span className="text-[11px] text-[#b45454] font-mono">[password]</span>
          )}
          {!element.enabled && (
            <span className="text-[10px] text-[#984747]">(disabled)</span>
          )}
          {element.offscreen && (
            <span className="text-[10px] text-[#f59e0b]">(offscreen)</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 max-h-[400px] overflow-auto font-mono text-[11px]">
      {elements.map((element, index) => renderElement(element, index))}
    </div>
  );
}

export default InspectionTree;