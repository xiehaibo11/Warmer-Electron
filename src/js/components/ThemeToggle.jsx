/**
 * ThemeToggle.jsx
 * 暗黑模式切换组件
 * 
 * 功能：
 * 1. 切换亮色/暗色主题
 * 2. 保存用户偏好到 localStorage
 * 3. 自动更新 HTML data-theme 属性
 */

const { useState, useEffect } = React;

// 主题常量
const Theme = {
  LIGHT: 'light',
  DARK: 'dark'
};

// LocalStorage 键名
const STORAGE_KEY = 'app_theme';

/**
 * 获取当前主题
 */
const getCurrentTheme = () => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && (stored === Theme.LIGHT || stored === Theme.DARK)) {
      return stored;
    }
  } catch (e) {
    console.warn('无法读取主题设置:', e);
  }
  
  // 默认检测系统主题
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? Theme.DARK : Theme.LIGHT;
};

/**
 * 更新 body 标签的 data-theme 属性
 */
const updateHtmlTheme = (theme) => {
  const body = document.body;
  body.setAttribute('data-theme', theme);
};

/**
 * 保存主题到 localStorage
 */
const saveTheme = (theme) => {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch (e) {
    console.warn('无法保存主题设置:', e);
  }
};

/**
 * 主题切换按钮组件
 */
function ThemeToggle({ className = '', style = {} }) {
  const [theme, setTheme] = useState(getCurrentTheme);

  // 初始化时应用主题
  useEffect(() => {
    console.log('[ThemeToggle] 初始化主题:', theme);
    updateHtmlTheme(theme);
  }, []);

  // 主题变化时更新 HTML 和保存设置
  useEffect(() => {
    console.log('[ThemeToggle] 主题变更为:', theme);
    updateHtmlTheme(theme);
    saveTheme(theme);
  }, [theme]);

  // 监听系统主题变化（可选功能）
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleChange = (e) => {
      // 只有在用户未手动设置时才跟随系统
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        const newTheme = e.matches ? Theme.DARK : Theme.LIGHT;
        setTheme(newTheme);
      }
    };

    // 某些浏览器使用 addEventListener，某些使用 addListener
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }
  }, []);

  // 切换主题
  const toggleTheme = () => {
    console.log('[ThemeToggle] 切换主题，当前:', theme);
    setTheme(prevTheme => {
      const newTheme = prevTheme === Theme.DARK ? Theme.LIGHT : Theme.DARK;
      console.log('[ThemeToggle] 新主题:', newTheme);
      return newTheme;
    });
  };

  const isDark = theme === Theme.DARK;

  return (
    <button
      className={`theme-toggle ${className}`}
      onClick={toggleTheme}
      title={isDark ? '切换到亮色模式' : '切换到暗色模式'}
      style={{
        width: '44px',
        height: '44px',
        padding: '6px',
        background: 'transparent',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        outline: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'transform 0.2s ease',
        WebkitTapHighlightColor: 'transparent',
        ...style
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'scale(1.1)';
        e.currentTarget.style.background = 'transparent';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.background = 'transparent';
      }}
      onMouseDown={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
      onMouseUp={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      <img 
        src="../assets/icons/暗黑模式.png" 
        alt={isDark ? '亮色模式' : '暗色模式'} 
        style={{
          width: '16px',
          height: '16px',
          display: 'block',
          opacity: isDark ? 1 : 0.7,
          transition: 'opacity 0.2s ease'
        }}
      />
    </button>
  );
}

// 导出组件和工具函数
window.ThemeToggle = ThemeToggle;
window.Theme = Theme;
window.getCurrentTheme = getCurrentTheme;
window.updateHtmlTheme = updateHtmlTheme;

console.log('[ThemeToggle] 暗黑模式组件已加载');

