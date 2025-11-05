/**
 * Media 区域组件
 */

const { useState, useRef } = React;

function MediaSection({ messageType, onShowCaptionDialog, mediaUrl, onMediaUrlChange, mediaFileName, onMediaFileNameChange }) {
  const [mediaTab, setMediaTab] = useState('Gallery');
  const fileInputRef = useRef(null);

  // 🎨 显示媒体输入的消息类型
  const mediaTypes = ['Text With Media', 'Button With Media', 'Sticker', 'Image', 'Video', 'Document', 'Audio'];
  if (!mediaTypes.includes(messageType)) {
    return null;
  }
  
  // 🎨 Sticker 类型简化显示（不需要 Caption）
  const isSticker = messageType === 'Sticker';
  const needsCaption = !isSticker;

  // 处理文件上传
  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 🎨 Sticker 类型只接受图片
    const validTypes = isSticker 
      ? ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
      : ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime'];
    
    if (!validTypes.includes(file.type)) {
      const formatMsg = isSticker 
        ? '请上传图片文件！\n支持格式: JPG, PNG, GIF, WEBP\n推荐: WEBP 格式'
        : '请上传有效的图片或视频文件！\n支持格式: JPG, PNG, GIF, WEBP, MP4, MOV';
      alert(formatMsg);
      return;
    }

    // 检查文件大小（限制为 10MB）
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      alert('文件大小不能超过 10MB！');
      return;
    }

    try {
      // 读取文件并转换为 base64
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64String = event.target.result;
        // 调用回调函数更新媒体 URL 和文件名
        if (onMediaUrlChange) {
          onMediaUrlChange(base64String);
        }
        if (onMediaFileNameChange) {
          onMediaFileNameChange(file.name);
        }
        console.log('文件上传成功:', file.name, '大小:', (file.size / 1024).toFixed(2), 'KB');
      };
      reader.onerror = () => {
        alert('文件读取失败，请重试！');
      };
      reader.readAsDataURL(file);
    } catch (error) {
      alert('文件处理失败: ' + error.message);
      console.error('File upload error:', error);
    } finally {
      // 重置 input 以便可以再次选择同一文件
      e.target.value = '';
    }
  };

  // 删除媒体
  const handleRemoveMedia = () => {
    if (onMediaUrlChange) {
      onMediaUrlChange('');
    }
    if (onMediaFileNameChange) {
      onMediaFileNameChange('');
    }
  };

  return (
    <div style={{ 
      width: '400px', 
      flexShrink: 0, 
      position: 'relative' 
    }}>
      <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--app-danger)' }}>
        * Media
      </label>
      <div style={{ 
        background: 'var(--app-surface)',
        border: '1px solid var(--app-border)',
        borderRadius: '4px',
        padding: '16px',
        height: mediaTab === 'Url' ? '219px' : (mediaUrl ? '144px' : '100px'),
        boxSizing: 'border-box',
        transition: 'height 0.3s ease'
      }}>
        {mediaTab === 'Gallery' ? (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* 顶部标签和按钮区域 */}
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: mediaUrl ? '12px' : '0' }}>
              <div style={{ display: 'flex', marginRight: '16px' }}>
                <button onClick={() => setMediaTab('Gallery')} style={{
                  padding: '6px 12px', background: 'var(--app-accent-light)', border: 'none',
                  borderBottom: '2px solid var(--app-accent)', cursor: 'pointer', fontSize: '13px',
                  color: 'var(--app-accent)', fontWeight: '500'
                }}>Gallery</button>
                <button onClick={() => setMediaTab('Url')} style={{
                  padding: '6px 12px', background: 'transparent', border: 'none',
                  borderBottom: '2px solid transparent', cursor: 'pointer', fontSize: '13px',
                  color: 'var(--app-text-secondary)', fontWeight: 'normal'
                }}>Url</button>
              </div>

              {/* 中间预览区域 */}
              {!mediaUrl && (
                <div style={{ 
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--app-text-light)', fontSize: '13px', marginRight: '16px'
                }}>
                  No media selected
                </div>
              )}

              {/* 右侧按钮 */}
              <div style={{ display: 'flex', gap: '8px', marginLeft: mediaUrl ? 'auto' : '0' }}>
                {/* 🎨 Sticker 不需要 Caption 按钮 */}
                {needsCaption && (
                  <button onClick={onShowCaptionDialog} style={{
                    padding: '6px 16px', background: 'var(--app-surface)', color: 'var(--app-text-secondary)',
                    border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer',
                    fontSize: '13px', fontWeight: '500', height: '32px'
                  }}>Caption</button>
                )}
                <button onClick={handleUploadClick} style={{
                  padding: '6px 16px', background: 'var(--app-info)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer',
                  fontSize: '13px', fontWeight: '500', height: '32px'
                }}>Upload</button>
                {/* 隐藏的文件输入框 */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/gif,image/webp,video/mp4,video/quicktime"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </div>
            </div>

            {/* 媒体预览区域 - 设计稿风格 */}
            {mediaUrl && (
              <div 
                onClick={onShowCaptionDialog}
                style={{ 
                  height: '68px',
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  background: 'var(--app-surface)',
                  borderRadius: '4px',
                  border: '2px solid #dc3545',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--app-surface-hover, #f5f5f5)';
                  e.currentTarget.style.borderColor = '#c82333';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'var(--app-surface)';
                  e.currentTarget.style.borderColor = '#dc3545';
                }}
              >
                {/* 左侧：小预览图 + 文件名 */}
                <div style={{ display: 'flex', alignItems: 'center', flex: 1, overflow: 'hidden' }}>
                  {/* 预览缩略图 */}
                  {mediaUrl.startsWith('data:image') ? (
                    <img 
                      src={mediaUrl} 
                      alt="Preview" 
                      style={{ 
                        width: '44px', 
                        height: '44px', 
                        objectFit: 'cover',
                        borderRadius: '4px',
                        marginRight: '12px',
                        border: '1px solid var(--app-border-light)',
                        flexShrink: 0
                      }}
                    />
                  ) : mediaUrl.startsWith('data:video') ? (
                    <div style={{
                      width: '44px',
                      height: '44px',
                      background: 'var(--app-surface-2)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: '12px',
                      fontSize: '20px',
                      flexShrink: 0
                    }}>
                      🎥
                    </div>
                  ) : (
                    <div style={{
                      width: '44px',
                      height: '44px',
                      background: 'var(--app-surface-2)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: '12px',
                      fontSize: '20px',
                      flexShrink: 0
                    }}>
                      📷
                    </div>
                  )}
                  
                  {/* 文件名 */}
                  <div style={{ 
                    fontSize: '14px', 
                    fontWeight: '400', 
                    color: 'var(--app-text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {mediaFileName || 'Uploaded file'}
                  </div>
                </div>

                {/* 右侧：删除图标 */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation(); // 阻止事件冒泡，避免触发父元素的 onClick
                    handleRemoveMedia();
                  }}
                  style={{
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'transparent',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '18px',
                    color: 'var(--app-text-secondary)',
                    marginLeft: '12px',
                    flexShrink: 0,
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.target.style.background = 'var(--app-surface-2)';
                    e.target.style.color = 'var(--app-danger)';
                  }}
                  onMouseLeave={(e) => {
                    e.target.style.background = 'transparent';
                    e.target.style.color = 'var(--app-text-secondary)';
                  }}
                  title="Delete media"
                >
                  🗑️
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ height: '100%' }}>
            <div style={{ 
              display: 'flex', marginBottom: '16px', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div style={{ display: 'flex' }}>
                <button onClick={() => setMediaTab('Gallery')} style={{
                  padding: '6px 12px', background: 'transparent', border: 'none',
                  borderBottom: '2px solid transparent', cursor: 'pointer', fontSize: '13px',
                  color: 'var(--app-text-secondary)', fontWeight: 'normal'
                }}>Gallery</button>
                <button onClick={() => setMediaTab('Url')} style={{
                  padding: '6px 12px', background: 'var(--app-accent-light)', border: 'none',
                  borderBottom: '2px solid var(--app-accent)', cursor: 'pointer', fontSize: '13px',
                  color: 'var(--app-accent)', fontWeight: '500'
                }}>Url</button>
              </div>
              
              <button style={{
                padding: '6px 16px', background: 'var(--app-info)', color: '#fff',
                border: 'none', borderRadius: '4px', cursor: 'pointer',
                fontSize: '13px', fontWeight: '500', height: '32px'
              }}>Add Url</button>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <div style={{ 
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'
              }}>
                <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text)' }}>Media 1</span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={onShowCaptionDialog} style={{
                    padding: '4px 12px', background: 'var(--app-surface-2)', border: '1px solid var(--app-border-light)',
                    borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-text-secondary)'
                  }}>Caption</button>
                  <button style={{
                    padding: '4px 12px', background: 'var(--app-surface)', border: '1px solid var(--app-danger)',
                    borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-danger)'
                  }}>Remove</button>
                </div>
              </div>
            </div>

            <div>
              <label style={{ 
                display: 'block', marginBottom: '8px', fontSize: '13px', 
                color: 'var(--app-text)', fontWeight: '500'
              }}>Media Url</label>
              <input type="text" placeholder="Enter Url" style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
                borderRadius: '4px', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
                background: 'var(--app-surface)', color: 'var(--app-text)'
              }} />
            </div>
          </div>
        )}

        <div style={{
          fontSize: '11px', color: 'var(--app-danger)', position: 'absolute',
          bottom: '-20px', left: 0
        }}>Media is required</div>
      </div>
    </div>
  );
}

window.MediaSection = MediaSection;

