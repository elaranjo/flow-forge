
'use client';

import { useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Trash } from 'lucide-react';
import { useParams } from 'next/navigation';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { trpc, RouterOutputs } from '@/lib/trpc';

type Override = RouterOutputs['calendar']['getAvailabilityOverrides'][number];

const timeSlots = Array.from({ length: 48 }, (_, i) => {
  const hours = Math.floor(i / 2);
  const minutes = (i % 2) * 30;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
});

const dateOverrideSchema = z.object({
  isBlocked: z.boolean(),
  timeSlots: z.array(
    z.object({
      startTime: z.string(),
      endTime: z.string(),
    })
  ),
});

type DateOverrideValues = z.infer<typeof dateOverrideSchema>;

interface DateOverrideDialogProps {
  date: Date;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  override?: Override;
}

export function DateOverrideDialog({
  date,
  open,
  onOpenChange,
  override,
}: DateOverrideDialogProps) {
  const params = useParams<{ serviceId: string }>();
  const form = useForm<DateOverrideValues>({
    resolver: zodResolver(dateOverrideSchema),
    defaultValues: {
      isBlocked: false,
      timeSlots: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'timeSlots',
  });

  const utils = trpc.useUtils();
  const upsertOverride = trpc.calendar.upsertAvailabilityOverride.useMutation({
    onSuccess: () => {
      utils.calendar.getAvailabilityOverrides.invalidate({ serviceId: params.serviceId });
      toast.success('Override saved successfully.');
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  useEffect(() => {
    if (override) {
      form.reset({
        isBlocked: override.isBlocked,
        timeSlots: override.timeSlots.map((ts) => ({
          startTime: ts.startTime,
          endTime: ts.endTime,
        })),
      });
    } else {
      form.reset({
        isBlocked: false,
        timeSlots: [],
      });
    }
  }, [override, form]);

  const onSubmit = form.handleSubmit((data) => {
    upsertOverride.mutate({
      serviceId: params.serviceId,
      date: date.toISOString(),
      ...data,
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Override availability for {date.toLocaleDateString()}
          </DialogTitle>
          <DialogDescription>
            You can either block this day entirely or set custom time slots.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4">
            <FormField
              control={form.control}
              name="isBlocked"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">Block this day</FormLabel>
                  </div>
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Custom time slots</h3>
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-center gap-2">
                  <FormField
                    control={form.control}
                    name={`timeSlots.${index}.startTime`}
                    render={({ field }) => (
                      <FormItem>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Start time" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {timeSlots.map((time) => (
                              <SelectItem key={time} value={time}>
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <span>-</span>
                  <FormField
                    control={form.control}
                    name={`timeSlots.${index}.endTime`}
                    render={({ field }) => (
                      <FormItem>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="End time" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {timeSlots.map((time) => (
                              <SelectItem key={time} value={time}>
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(index)}
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() => append({ startTime: '09:00', endTime: '17:00' })}
              >
                Add time slot
              </Button>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={upsertOverride.isPending}>
                {upsertOverride.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
