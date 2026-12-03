export const controlTypeColors: Record<string, string> = {
  Window: '#496957',
  Button: '#6d5a8c',
  Edit: '#436d8e',
  List: '#8a6d2f',
  ListItem: '#8a6d2f',
  Text: '#965a67',
  Tree: '#6d5a8c',
  TreeItem: '#6d5a8c',
  Pane: '#7d8d82',
  Group: '#7d8d82',
  Tab: '#7d8d82',
  Menu: '#7d8d82',
  MenuBar: '#7d8d82',
  MenuItem: '#7d8d82',
  ToolBar: '#7d8d82',
  StatusBar: '#7d8d82',
  ProgressBar: '#f59e0b',
  Slider: '#f59e0b',
  ScrollBar: '#7d8d82',
  ComboBox: '#6d5a8c',
  CheckBox: '#6d5a8c',
  RadioButton: '#6d5a8c',
  Image: '#965a67',
  Hyperlink: '#436d8e',
  Document: '#436d8e',
  DataGrid: '#8a6d2f',
  DataItem: '#8a6d2f',
  Table: '#8a6d2f',
  Custom: '#7d8d82',
};

export const formatExeName = (path: string): string => {
  const parts = path.split('\\');
  return parts[parts.length - 1] || path;
};