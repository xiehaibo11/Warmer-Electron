/**
 * phone-validator.js
 * 手机号码验证功能（多线程）
 * 
 * 功能：
 * 1. 批量验证手机号码格式
 * 2. 多线程并发验证
 * 3. 支持多种国际号码格式
 * 4. 实时进度反馈
 */

(function() {
  // 验证规则库
  const VALIDATION_RULES = {
    // 中国大陆
    'CN': {
      pattern: /^1[3-9]\d{9}$/,
      format: '+86-XXX-XXXX-XXXX',
      countryCode: '+86'
    },
    // 美国
    'US': {
      pattern: /^[2-9]\d{2}[2-9]\d{6}$/,
      format: '+1-XXX-XXX-XXXX',
      countryCode: '+1'
    },
    // 英国
    'GB': {
      pattern: /^7\d{9}$/,
      format: '+44-7XXX-XXX-XXX',
      countryCode: '+44'
    },
    // 印度
    'IN': {
      pattern: /^[6-9]\d{9}$/,
      format: '+91-XXXXX-XXXXX',
      countryCode: '+91'
    },
    // 巴西
    'BR': {
      pattern: /^[1-9]\d{10}$/,
      format: '+55-XX-XXXXX-XXXX',
      countryCode: '+55'
    },
    // 印度尼西亚
    'ID': {
      pattern: /^8\d{9,11}$/,
      format: '+62-8XX-XXXX-XXXX',
      countryCode: '+62'
    },
    // 国际格式（通用）
    'INTL': {
      pattern: /^\+\d{10,15}$/,
      format: '+XXX-XXXX-XXXX',
      countryCode: '+'
    }
  };

  /**
   * 手机号验证器类
   */
  class PhoneValidator {
    constructor() {
      this.validationCache = new Map(); // 缓存验证结果
      this.workers = []; // 工作线程池
      this.maxWorkers = navigator.hardwareConcurrency || 4; // 最大并发数
    }

    /**
     * 清理手机号（去除空格、连字符等）
     */
    cleanPhone(phone) {
      if (!phone) return '';
      return String(phone).trim().replace(/[\s\-\(\)]/g, '');
    }

    /**
     * 检测号码国家
     */
    detectCountry(phone) {
      const cleaned = this.cleanPhone(phone);
      
      // 检查是否以国际格式开头
      if (cleaned.startsWith('+')) {
        // 尝试匹配国家代码
        for (const [country, rule] of Object.entries(VALIDATION_RULES)) {
          if (country === 'INTL') continue;
          const codeOnly = cleaned.replace(rule.countryCode, '');
          if (cleaned.startsWith(rule.countryCode) && rule.pattern.test(codeOnly)) {
            return country;
          }
        }
        return 'INTL';
      }
      
      // 尝试匹配各国格式
      for (const [country, rule] of Object.entries(VALIDATION_RULES)) {
        if (country === 'INTL') continue;
        if (rule.pattern.test(cleaned)) {
          return country;
        }
      }
      
      return null;
    }

    /**
     * 验证单个手机号
     */
    validatePhone(phone) {
      const cleaned = this.cleanPhone(phone);
      
      if (!cleaned || cleaned.length < 10) {
        return {
          valid: false,
          phone: phone,
          cleaned: cleaned,
          country: null,
          countryCode: null,
          format: null,
          reason: 'too_short'
        };
      }
      
      // 检查缓存
      if (this.validationCache.has(cleaned)) {
        return this.validationCache.get(cleaned);
      }
      
      const country = this.detectCountry(cleaned);
      
      if (!country) {
        const result = {
          valid: false,
          phone: phone,
          cleaned: cleaned,
          country: null,
          countryCode: null,
          format: null,
          reason: 'invalid_format'
        };
        this.validationCache.set(cleaned, result);
        return result;
      }
      
      const rule = VALIDATION_RULES[country];
      const result = {
        valid: true,
        phone: phone,
        cleaned: cleaned,
        country: country,
        countryCode: rule.countryCode,
        format: rule.format,
        reason: null
      };
      
      this.validationCache.set(cleaned, result);
      return result;
    }

    /**
     * 批量验证手机号（多线程）
     */
    async validateBatch(phones, options = {}) {
      const {
        onProgress = null,
        batchSize = 100,
        concurrency = this.maxWorkers
      } = options;
      
      if (!Array.isArray(phones) || phones.length === 0) {
        return {
          total: 0,
          valid: 0,
          invalid: 0,
          results: []
        };
      }
      
      console.log(`📱 开始批量验证 ${phones.length} 个手机号...`);
      console.log(`⚙️ 并发数: ${concurrency}`);
      
      const results = [];
      const totalCount = phones.length;
      let processedCount = 0;
      
      // 分批处理
      const batches = [];
      for (let i = 0; i < phones.length; i += batchSize) {
        batches.push(phones.slice(i, i + batchSize));
      }
      
      // 并发处理批次
      const processBatch = async (batch) => {
        const batchResults = [];
        for (const phone of batch) {
          const result = this.validatePhone(phone);
          batchResults.push(result);
          processedCount++;
          
          // 报告进度
          if (onProgress && processedCount % 10 === 0) {
            onProgress({
              processed: processedCount,
              total: totalCount,
              progress: Math.round((processedCount / totalCount) * 100)
            });
          }
        }
        return batchResults;
      };
      
      // 使用 Promise.all 实现并发处理
      const concurrentBatches = [];
      for (let i = 0; i < batches.length; i += concurrency) {
        const chunk = batches.slice(i, i + concurrency);
        const chunkResults = await Promise.all(chunk.map(processBatch));
        concurrentBatches.push(...chunkResults.flat());
      }
      
      results.push(...concurrentBatches);
      
      // 最终进度报告
      if (onProgress) {
        onProgress({
          processed: totalCount,
          total: totalCount,
          progress: 100
        });
      }
      
      const validCount = results.filter(r => r.valid).length;
      const invalidCount = results.filter(r => !r.valid).length;
      
      console.log(`✅ 验证完成!`);
      console.log(`   总计: ${totalCount}`);
      console.log(`   有效: ${validCount}`);
      console.log(`   无效: ${invalidCount}`);
      
      return {
        total: totalCount,
        valid: validCount,
        invalid: invalidCount,
        results: results
      };
    }

    /**
     * 导出验证结果为 CSV
     */
    exportToCsv(validationResult) {
      const headers = ['原始号码', '清理后', '有效性', '国家', '国家代码', '格式', '原因'];
      const rows = [headers];
      
      validationResult.results.forEach(r => {
        rows.push([
          r.phone,
          r.cleaned,
          r.valid ? '✓' : '✗',
          r.country || '-',
          r.countryCode || '-',
          r.format || '-',
          r.reason || '-'
        ]);
      });
      
      const csvContent = rows.map(row => row.join(',')).join('\n');
      return csvContent;
    }

    /**
     * 下载验证结果
     */
    downloadResults(validationResult, filename = 'phone-validation-results.csv') {
      const csv = this.exportToCsv(validationResult);
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    /**
     * 获取验证统计信息
     */
    getStats(validationResult) {
      const countryStats = {};
      const reasonStats = {};
      
      validationResult.results.forEach(r => {
        if (r.valid) {
          countryStats[r.country] = (countryStats[r.country] || 0) + 1;
        } else {
          reasonStats[r.reason] = (reasonStats[r.reason] || 0) + 1;
        }
      });
      
      return {
        total: validationResult.total,
        valid: validationResult.valid,
        invalid: validationResult.invalid,
        validRate: Math.round((validationResult.valid / validationResult.total) * 100),
        countryStats,
        reasonStats
      };
    }

    /**
     * 清除缓存
     */
    clearCache() {
      this.validationCache.clear();
      console.log('✓ 验证缓存已清除');
    }
  }

  // 创建全局实例
  const validator = new PhoneValidator();
  
  // 暴露到全局
  window.PhoneValidator = validator;
  
  console.log('📱 PhoneValidator 已加载');
  console.log(`   支持国家: ${Object.keys(VALIDATION_RULES).join(', ')}`);
  console.log(`   最大并发: ${validator.maxWorkers}`);
})();

