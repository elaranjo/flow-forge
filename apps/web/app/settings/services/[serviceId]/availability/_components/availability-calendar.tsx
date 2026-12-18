
'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';

import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { trpc } from '@/lib/trpc';
import { useParams } from 'next/navigation';

import { DateOverrideDialog } from './date-override-dialog';

const availabilitySchema = z.object({
  weekly: z.array(
    z.object({
      day: z.number(),
      enabled: z.boolean(),
      startTime: z.string().optional(),
      endTime: z.string().optional(),
    })
  ),
});

type AvailabilityValues = z.infer<typeof availabilitySchema>;

const daysOfWeek = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const timeSlots = Array.from({ length: 48 }, (_, i) => {
  const hours = Math.floor(i / 2);
  const minutes = (i % 2) * 30;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
});

export function AvailabilityCalendar() {
  const params = useParams<{ serviceId: string }>();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [isOverrideDialogOpen, setIsOverrideDialogOpen] = useState(false);

  const { data: service, isLoading: isLoadingService } = trpc.calendar.getService.useQuery({ id: params.serviceId });
  const { data: availability, isLoading: isLoadingAvailability } = trpc.calendar.getAvailability.useQuery({ serviceId: params.serviceId });
  const { data: overrides, isLoading: isLoadingOverrides } = trpc.calendar.getAvailabilityOverrides.useQuery({ serviceId: params.serviceId });

  const form = useForm<AvailabilityValues>({
    resolver: zodResolver(availabilitySchema),
    defaultValues: {
      weekly: daysOfWeek.map((_, index) => ({
        day: index,
        enabled: false,
        startTime: '09:00',
        endTime: '17:00',
      })),
    },
  });

  const utils = trpc.useUtils();
  const updateAvailability = trpc.calendar.updateAvailability.useMutation({
    onSuccess: () => {
      utils.calendar.getAvailability.invalidate({ serviceId: params.serviceId });
      toast.success('Availability updated successfully.');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  useEffect(() => {
    if (availability) {
      const weekly = daysOfWeek.map((_, index) => {
        const window = availability.windows.find((w) => w.day === index);
        return {
          day: index,
          enabled: !!window,
          startTime: window?.startTime ?? '09:00',
          endTime: window?.endTime ?? '17:00',
        };
      });
      form.reset({ weekly });
    }
  }, [availability, form]);

  const onSubmit = form.handleSubmit((data) => {
    updateAvailability.mutate({
      serviceId: params.serviceId,
      ...data,
    });
  });

  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date);
      setIsOverrideDialogOpen(true);
    }
  };

  const overrideDates = overrides?.map((o) => new Date(o.date)) ?? [];

  if (isLoadingService || isLoadingAvailability || isLoadingOverrides) {
    return <div>Loading...</div>;
  }

  if (!service) {
    return <div>Service not found.</div>;
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Weekly Availability</CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={onSubmit} className="space-y-4">
                  {daysOfWeek.map((day, index) => (
                    <div key={day} className="flex items-center justify-between p-4 border rounded-md">
                      <div className="flex items-center gap-4">
                        <FormField
                          control={form.control}
                          name={`weekly.${index}.enabled`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <span className="font-medium">{day}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FormField
                          control={form.control}
                          name={`weekly.${index}.startTime`}
                          render={({ field }) => (
                            <FormItem>
                              <Select
                                onValueChange={field.onChange}
                                value={field.value}
                                // eslint-disable-next-line react-hooks/incompatible-library
                                disabled={!form.watch(`weekly.${index}.enabled`)}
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
                          name={`weekly.${index}.endTime`}
                          render={({ field }) => (
                            <FormItem>
                              <Select
                                onValueChange={field.onChange}
                                value={field.value}
                                 
                                disabled={!form.watch(`weekly.${index}.enabled`)}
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
                      </div>
                    </div>
                  ))}
                  <Button type="submit" disabled={updateAvailability.isPending}>
                    {updateAvailability.isPending ? 'Saving...' : 'Save Changes'}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
        <div>
          <Card>
            <CardHeader>
              <CardTitle>Date Overrides</CardTitle>
            </CardHeader>
            <CardContent>
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
                className="rounded-md border"
                modifiers={{ override: overrideDates }}
                modifiersStyles={{ override: { border: '2px solid' } }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
      {selectedDate && (
        <DateOverrideDialog
          date={selectedDate}
          open={isOverrideDialogOpen}
          onOpenChange={setIsOverrideDialogOpen}
          override={overrides?.find(
            (o) => o.date.toDateString() === selectedDate.toDateString()
          )}
        />
      )}
    </>
  );
}
