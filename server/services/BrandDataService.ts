/**
 * BrandDataService - Сервис для сбора информации о бренде из различных источников
 * Собирает данные из VK групп и веб-сайтов для обновления базы знаний
 */

import { VKService } from './VKService.js';
import type { InsertBrandKnowledge } from '@shared/schema.js';

interface WebsiteInfo {
  title?: string;
  description?: string;
  content: string;
  url: string;
}

interface VKProduct {
  id: number;
  title: string;
  description?: string;
  price: {
    amount: number;
    currency: {
      id: number;
      name: string;
    };
    text: string;
  };
  availability: number;
}

interface BrandInfo {
  vkData?: {
    name: string;
    description?: string;
    posts: string[];
    products: VKProduct[];
    membersCount?: number;
    site?: string;
    status?: string;
  };
  websiteData?: WebsiteInfo[];
}

export class BrandDataService {
  private vkService: VKService | null = null;

  constructor() {}

  /**
   * Инициализация VK сервиса с токеном
   */
  async initVKService(): Promise<boolean> {
    try {
      const vkToken = process.env.VK_ACCESS_TOKEN;
      if (!vkToken) {
        console.log('⚠️ VK_ACCESS_TOKEN not found, VK data collection will be skipped');
        return false;
      }

      this.vkService = await VKService.create(vkToken);
      if (!this.vkService) {
        console.log('❌ Failed to create VK service');
        return false;
      }

      console.log('✅ VK service initialized successfully');
      return true;
    } catch (error) {
      console.error('❌ Error initializing VK service:', error);
      return false;
    }
  }

  /**
   * Получение информации о бренде из VK группы
   */
  async getBrandDataFromVK(groupIdentifier: string): Promise<BrandInfo['vkData'] | null> {
    try {
      if (!this.vkService) {
        const initialized = await this.initVKService();
        if (!initialized) {
          return null;
        }
      }

      console.log(`🔍 Getting brand data from VK for: ${groupIdentifier}`);

      // Попробуем найти группу по названию или получить напрямую по ID
      let groupId = groupIdentifier;
      
      // Если это не число, ищем группу по названию
      if (isNaN(Number(groupIdentifier))) {
        const searchResults = await this.vkService!.searchGroups(groupIdentifier, 5);
        if (searchResults.length === 0) {
          console.log(`❌ No VK group found for: ${groupIdentifier}`);
          return null;
        }
        groupId = searchResults[0].id.toString();
        console.log(`✅ Found VK group: ${searchResults[0].name} (ID: ${groupId})`);
      }

      const brandData = await this.vkService!.getBrandInfoFromGroup(groupId);
      if (!brandData) {
        return null;
      }

      const { info, posts, products } = brandData;

      return {
        name: info.name,
        description: info.description,
        posts: posts.map(post => post.text).filter(text => text && text.length > 10),
        products: products || [],
        membersCount: info.members_count,
        site: info.site,
        status: info.status
      };

    } catch (error) {
      console.error(`❌ Error getting VK brand data for ${groupIdentifier}:`, error);
      return null;
    }
  }

  /**
   * Получение информации с веб-сайта (упрощенный веб-скрейпинг)
   */
  async getBrandDataFromWebsite(url: string): Promise<WebsiteInfo | null> {
    try {
      console.log(`🌐 Fetching brand data from website: ${url}`);

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const html = await response.text();

      // Простой парсинг HTML для извлечения основной информации
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const descriptionMatch = html.match(/<meta[^>]*name=['""]description['""][^>]*content=['""]([^'"]*)['""][^>]*>/i);
      
      // Извлекаем текстовый контент (упрощенно)
      let content = html
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 5000); // Ограничиваем размер

      return {
        title: titleMatch ? titleMatch[1].trim() : undefined,
        description: descriptionMatch ? descriptionMatch[1].trim() : undefined,
        content,
        url
      };

    } catch (error) {
      console.error(`❌ Error fetching website data from ${url}:`, error);
      return null;
    }
  }

  /**
   * Получение полной информации о бренде из всех источников
   */
  async getCompleteBrandInfo(vkGroupIdentifier: string, websiteUrl?: string): Promise<BrandInfo> {
    console.log(`🏢 Collecting complete brand information...`);
    
    const brandInfo: BrandInfo = {};

    // Получаем данные из VK
    try {
      brandInfo.vkData = await this.getBrandDataFromVK(vkGroupIdentifier);
      if (brandInfo.vkData) {
        console.log(`✅ VK data collected for: ${brandInfo.vkData.name}`);
      }
    } catch (error) {
      console.error('❌ Error collecting VK data:', error);
    }

    // Получаем данные с сайта
    if (websiteUrl) {
      try {
        const websiteData = await this.getBrandDataFromWebsite(websiteUrl);
        if (websiteData) {
          brandInfo.websiteData = [websiteData];
          console.log(`✅ Website data collected from: ${websiteUrl}`);
        }
      } catch (error) {
        console.error(`❌ Error collecting website data from ${websiteUrl}:`, error);
      }
    }

    // Если есть ссылка на сайт в VK данных, попробуем получить и её
    if (brandInfo.vkData?.site && brandInfo.vkData.site !== websiteUrl) {
      try {
        const additionalWebsiteData = await this.getBrandDataFromWebsite(brandInfo.vkData.site);
        if (additionalWebsiteData) {
          brandInfo.websiteData = brandInfo.websiteData || [];
          brandInfo.websiteData.push(additionalWebsiteData);
          console.log(`✅ Additional website data collected from VK link: ${brandInfo.vkData.site}`);
        }
      } catch (error) {
        console.error(`❌ Error collecting additional website data from ${brandInfo.vkData.site}:`, error);
      }
    }

    return brandInfo;
  }

  /**
   * Конвертация собранной информации в записи базы знаний
   */
  convertToKnowledgeEntries(brandInfo: BrandInfo): InsertBrandKnowledge[] {
    const entries: InsertBrandKnowledge[] = [];

    // Основная информация о компании из VK
    if (brandInfo.vkData) {
      const vkData = brandInfo.vkData;
      
      // Основная информация
      entries.push({
        title: `Основная информация о ${vkData.name}`,
        content: `${vkData.name} - ${vkData.description || 'Российский бренд одежды'}. ${vkData.membersCount ? `Подписчиков в VK: ${vkData.membersCount.toLocaleString()}.` : ''} ${vkData.status || ''}`,
        category: 'company',
        subCategory: 'основная_информация',
        source: 'vk_api',
        sourceType: 'auto',
        confidence: 85,
        tags: ['company', 'основная_информация', 'vk'],
        relatedUrls: vkData.site ? [vkData.site] : undefined
      });

      // Если есть сайт
      if (vkData.site) {
        entries.push({
          title: 'Официальный сайт',
          content: `Официальный сайт компании: ${vkData.site}`,
          category: 'company',
          subCategory: 'контакты',
          source: 'vk_api',
          sourceType: 'auto',
          confidence: 90,
          tags: ['website', 'контакты'],
          relatedUrls: [vkData.site]
        });
      }

      // Информация из постов VK (если есть содержательные посты)
      if (vkData.posts && vkData.posts.length > 0) {
        const meaningfulPosts = vkData.posts.filter(post => post.length > 50);
        if (meaningfulPosts.length > 0) {
          entries.push({
            title: 'Активность в социальных сетях',
            content: `Последние публикации в VK:\n${meaningfulPosts.slice(0, 3).join('\n\n')}`,
            category: 'marketing',
            subCategory: 'социальные_сети',
            source: 'vk_api',
            sourceType: 'auto',
            confidence: 75,
            tags: ['социальные_сети', 'публикации', 'vk'],
            relatedUrls: [`https://vk.com/${vkData.name.toLowerCase()}`]
          });
        }
      }

      // Информация о товарах из VK магазина
      if (vkData.products && vkData.products.length > 0) {
        const productsList = vkData.products.map(product => {
          const price = product.price?.text || `${product.price?.amount || 0} руб.`;
          return `- ${product.title}${product.description ? ` - ${product.description.substring(0, 100)}` : ''} (Цена: ${price})`;
        }).join('\n');

        entries.push({
          title: 'Каталог товаров',
          content: `Товары в магазине VK (${vkData.products.length} позиций):\n${productsList}`,
          category: 'products',
          subCategory: 'каталог',
          source: 'vk_api',
          sourceType: 'auto',
          confidence: 90,
          tags: ['товары', 'каталог', 'цены', 'vk_market'],
          relatedUrls: vkData.site ? [vkData.site] : undefined
        });
      }
    }

    // Информация с веб-сайтов
    if (brandInfo.websiteData) {
      brandInfo.websiteData.forEach((websiteData, index) => {
        entries.push({
          title: `Информация с сайта${index > 0 ? ` ${index + 1}` : ''}`,
          content: `${websiteData.title ? `Заголовок: ${websiteData.title}\n` : ''}${websiteData.description ? `Описание: ${websiteData.description}\n` : ''}Основной контент: ${websiteData.content.substring(0, 1000)}${websiteData.content.length > 1000 ? '...' : ''}`,
          category: 'company',
          subCategory: 'сайт',
          source: websiteData.url,
          sourceType: 'web_search',
          confidence: 80,
          tags: ['сайт', 'веб_контент'],
          relatedUrls: [websiteData.url]
        });
      });
    }

    return entries;
  }

  /**
   * Основной метод для сбора и создания записей о бренде
   */
  async collectAndCreateBrandKnowledge(vkGroupIdentifier: string, websiteUrl?: string): Promise<InsertBrandKnowledge[]> {
    console.log(`🚀 Starting brand knowledge collection for: ${vkGroupIdentifier}`);
    
    try {
      // Собираем информацию из всех источников
      const brandInfo = await this.getCompleteBrandInfo(vkGroupIdentifier, websiteUrl);
      
      // Конвертируем в записи базы знаний
      const knowledgeEntries = this.convertToKnowledgeEntries(brandInfo);
      
      console.log(`✅ Created ${knowledgeEntries.length} brand knowledge entries`);
      return knowledgeEntries;
      
    } catch (error) {
      console.error('❌ Error collecting brand knowledge:', error);
      return [];
    }
  }
}