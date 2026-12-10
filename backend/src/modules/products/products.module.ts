import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { BrowserLearner } from './browser-learner.service';
import { CrawlerService } from './crawler.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({ imports: [AgentModule], controllers: [ProductsController], providers: [ProductsService, CrawlerService, BrowserLearner], exports: [ProductsService, BrowserLearner] })
export class ProductsModule {}
