import { Module } from '@nestjs/common';
import { CrawlerService } from './crawler.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({ controllers: [ProductsController], providers: [ProductsService, CrawlerService], exports: [ProductsService] })
export class ProductsModule {}
