import { BadRequestException, PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/** Refuses a request body that doesn't match, and drops unknown fields. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    throw new BadRequestException(
      result.error.issues.map((issue) =>
        issue.path.length
          ? `${issue.path.join('.')}: ${issue.message}`
          : issue.message,
      ),
    );
  }
}
